// Package scanner handles directory scanning for generating SBOMs (Software Bill of Materials).
package scanner

import (
	"context"
	"sync"
	"time"

	_ "modernc.org/sqlite" // required for rpmdb and other features

	"github.com/anchore/syft/syft"
	"github.com/anchore/syft/syft/sbom"
	"github.com/anchore/syft/syft/source"
	"github.com/spf13/viper"
)

type Worker struct {
	ID int

	ctx        context.Context
	mu         sync.Mutex
	scanCancel context.CancelFunc
}

func (w *Worker) CancelScan() bool {
	w.mu.Lock()
	defer w.mu.Unlock()

	if w.scanCancel == nil {
		return false
	}

	w.scanCancel()

	return true
}

type Scanner struct {
	mu      sync.RWMutex
	wg      sync.WaitGroup
	queue   []string
	workers map[int]*Worker
}

func NewScanner(ctx context.Context) *Scanner {
	numWorkers := viper.GetInt("scanner.workers.count")
	if numWorkers <= 0 {
		numWorkers = 1
	}

	workers := make(map[int]*Worker)

	for i := range numWorkers {
		workers[i] = &Worker{
			ID:  i,
			ctx: ctx,
		}
	}

	return &Scanner{
		queue:   make([]string, 0),
		workers: workers,
	}
}

func (s *Scanner) Enqueue(dir string) {
	s.mu.Lock()
	s.queue = append(s.queue, dir)
	s.mu.Unlock()
}

func (s *Scanner) Dequeue() (string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if len(s.queue) == 0 {
		return "", false
	}

	result := s.queue[0]
	s.queue[0] = ""
	s.queue = s.queue[1:]

	return result, true
}

func (s *Scanner) CancelScan(workerID int) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()

	worker, exists := s.workers[workerID]
	if !exists {
		return false
	}

	return worker.CancelScan()
}

func (s *Scanner) CancelAllScans() {
	s.mu.RLock()
	defer s.mu.RUnlock()

	for _, worker := range s.workers {
		worker.CancelScan()
	}
}

func (s *Scanner) Run(
	onResult func(workerID int, target string, data sbom.SBOM, err error),
) {
	for _, worker := range s.workers {
		s.wg.Go(func() {
			worker.runWorker(s, onResult)
		})
	}

	s.wg.Wait()
}

func (w *Worker) runWorker(
	scanner *Scanner,
	onResult func(workerID int, target string, data sbom.SBOM, err error),
) {
	sleepTime := viper.GetDuration("scanner.workers.sleep")
	if sleepTime <= 0 {
		sleepTime = 5 * time.Second
	}

	scanTimeout := viper.GetDuration("scanner.scan.timeout")
	if scanTimeout <= 0 {
		scanTimeout = 30 * time.Minute
	}

	for {
		if w.ctx.Err() != nil {
			return
		}

		target, ok := scanner.Dequeue()
		if !ok {
			select {
			case <-w.ctx.Done():
				return
			case <-time.After(sleepTime):
				continue
			}
		}

		scanCtx, cancelScan := context.WithTimeout(w.ctx, scanTimeout)

		w.mu.Lock()
		w.scanCancel = cancelScan
		w.mu.Unlock()

		data, err := Scan(scanCtx, target)

		w.mu.Lock()

		if err == nil {
			err = scanCtx.Err()
		}

		w.scanCancel = nil

		w.mu.Unlock()

		cancelScan()

		onResult(w.ID, target, data, err)
	}
}

func Scan(ctx context.Context, dir string) (sbom.SBOM, error) {
	src, err := getSource(ctx, dir)
	if err != nil {
		return sbom.SBOM{}, err
	}
	defer src.Close()

	data, err := getSBOM(ctx, src)
	if err != nil {
		return sbom.SBOM{}, err
	}

	return data, nil
}

func getSource(ctx context.Context, input string) (source.Source, error) {
	exclude := viper.GetStringSlice("scanner.exclude")

	cfg := syft.DefaultGetSourceConfig().
		WithExcludeConfig(source.ExcludeConfig{
			Paths: exclude,
		})

	src, err := syft.GetSource(ctx, input, cfg)
	if err != nil {
		return nil, err
	}

	return src, nil
}

func getSBOM(ctx context.Context, src source.Source) (sbom.SBOM, error) {
	s, err := syft.CreateSBOM(ctx, src, nil)
	if err != nil {
		return sbom.SBOM{}, err
	}

	return *s, nil
}
