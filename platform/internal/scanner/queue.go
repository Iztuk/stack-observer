package scanner

import (
	"context"
	"database/sql"
	"errors"
	"log"
	"stack-observer-platform/internal/repository"
	"time"

	"github.com/anchore/grype/grype/vulnerability"
)

type Worker struct {
	db           *sql.DB
	queries      *repository.Queries
	scanner      *Scanner
	logger       *log.Logger
	pollInterval time.Duration
}

func NewWorker(
	provider vulnerability.Provider,
	status *vulnerability.ProviderStatus,
	db *sql.DB,
	q *repository.Queries,
	logger *log.Logger,
	pollInterval time.Duration,
) *Worker {
	if pollInterval <= 0 {
		pollInterval = 5 * time.Second
	}

	return &Worker{
		db:           db,
		queries:      q,
		scanner:      NewScanner(provider, status, db, q),
		logger:       logger,
		pollInterval: pollInterval,
	}
}

func (w *Worker) Run(
	ctx context.Context,
	dbDirectory string,
	dbAutoUpdate bool,
	dbUpdateInterval time.Duration,
) {
	w.logger.Println("SBOM scanner worker started.")
	defer w.logger.Println("SBOM scanner worker stopped.")

	defer w.closeScanner()

	if dbUpdateInterval <= 0 {
		dbUpdateInterval = 6 * time.Hour
	}

	var nextUpdate time.Time

	if dbAutoUpdate {
		nextUpdate = time.Now().Add(dbUpdateInterval)
	}

	for {
		if ctx.Err() != nil {
			return
		}

		// Check for database updates between scans.
		if dbAutoUpdate && !time.Now().Before(nextUpdate) {
			w.updateVulnerabilityDB(dbDirectory)

			if w.scanner == nil {
				nextUpdate = time.Now().Add(time.Minute)
			} else {
				nextUpdate = time.Now().Add(dbUpdateInterval)
			}
		}

		if ctx.Err() != nil {
			return
		}

		// Do not process SBOMs without a vulnerability database.
		if w.scanner == nil {
			w.wait(ctx, nextUpdate)
			continue
		}

		sbom, err := w.queries.NextPendingSBOM(ctx)
		if err != nil {
			if ctx.Err() != nil {
				return
			}

			if !errors.Is(err, sql.ErrNoRows) {
				w.logger.Printf("failed to retrieve pending SBOM: %v", err)
			}

			w.wait(ctx, nextUpdate)

			continue
		}

		err = w.scanner.Scan(ctx, sbom.ID, sbom.Content)
		if err != nil {
			if ctx.Err() != nil {
				return
			}

			w.logger.Printf("failed to scan SBOM: %v", err)

			rows, err := w.queries.FailSBOM(ctx, sbom.ID)
			if err != nil {
				w.logger.Printf("failed to update SBOM status: %v", err)

				w.wait(ctx, nextUpdate)
				continue
			}

			if rows != 1 {
				w.logger.Printf(
					"failed to update SBOM %s: expected 1 affected row, got %d",
					sbom.ID,
					rows,
				)
			}

			continue
		}

		w.logger.Printf("successfully scanned SBOM: %s", sbom.ID)
	}
}

func (w *Worker) updateVulnerabilityDB(directory string) {
	w.logger.Println("checking for vulnerability database updates")

	w.closeScanner()

	provider, status, err := InitVulnerabilityDB(directory, true)
	if err != nil {
		w.logger.Printf("failed to update vulnerability database: %v", err)

		if provider != nil {
			provider.Close()
		}

		w.logger.Println("attempting to reload existing vulnerability database")

		provider, status, err = InitVulnerabilityDB(directory, false)
		if err != nil {
			if provider != nil {
				provider.Close()
			}

			w.logger.Printf(
				"failed to reload vulnerability database: %v",
				err,
			)

			w.logger.Println(
				"SBOM processing paused; retrying database initialization in 1 minute",
			)

			return
		}
	}

	if provider == nil {
		w.logger.Println("vulnerability database provider is unavailable")
		return
	}

	w.scanner = NewScanner(
		provider,
		status,
		w.db,
		w.queries,
	)

	w.logger.Println("vulnerability database successfully loaded")
}

func (w *Worker) closeScanner() {
	if w.scanner == nil {
		return
	}

	if err := w.scanner.provider.Close(); err != nil {
		w.logger.Printf("failed to close vulnerability provider: %v", err)
	}

	w.scanner = nil
}

func (w *Worker) wait(ctx context.Context, nextUpdate time.Time) {
	delay := w.pollInterval

	if !nextUpdate.IsZero() {
		delay = min(delay, time.Until(nextUpdate))
	}

	if delay <= 0 {
		return
	}

	timer := time.NewTimer(delay)
	defer timer.Stop()

	select {
	case <-ctx.Done():
	case <-timer.C:
	}
}
