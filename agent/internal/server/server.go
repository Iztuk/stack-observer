// Package server handles server process for agent
package server

import (
	"context"
	"fmt"
	"io"
	"log"
	"math/rand"
	"os"
	"path/filepath"
	"stack-observer-agent/internal/client"
	"stack-observer-agent/internal/scanner"
	"sync"
	"time"

	"github.com/anchore/syft/syft/format"
	"github.com/anchore/syft/syft/format/syftjson"
	"github.com/anchore/syft/syft/sbom"
	"github.com/spf13/viper"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func StartServer(ctx context.Context, heartbeatInterval time.Duration, mode, logPath string, background bool) (serverErr error) {
	appLogger, appLogFile, err := newLogger(
		logPath,
		!background,
		log.Ldate|log.Ltime,
	)
	if err != nil {
		return fmt.Errorf(
			"failed to configure application logger: %w",
			err,
		)
	}
	defer appLogFile.Close()

	previousLogWriter := log.Writer()

	log.SetOutput(
		appLogger.Writer(),
	)
	defer log.SetOutput(previousLogWriter)

	// Log any error returned by the agent server.
	defer func() {
		if serverErr != nil {
			appLogger.Printf("agent server error: %v", serverErr)
		}

		appLogger.Println("StackObserver agent stopped")
	}()

	if mode != "persistent" && mode != "oneshot" {
		return fmt.Errorf("invalid agent mode: %s", mode)
	}

	initScan := viper.GetBool("scanner.init")
	dirs := viper.GetStringSlice("scanner.directories")
	scanInterval := viper.GetDuration("scanner.scan.interval")

	if scanInterval <= 0 {
		scanInterval = 6 * time.Hour
	}

	if mode == "oneshot" && len(dirs) == 0 {
		return fmt.Errorf("no scanner directories configured")
	}

	tlsEnabled := viper.GetBool("platform.tls.enabled")
	mutualTLS := viper.GetBool("platform.tls.mutual")

	switch {
	case tlsEnabled && mutualTLS:
		appLogger.Println("gRPC transport configured with mutual TLS")

	case tlsEnabled:
		appLogger.Println("gRPC transport configured with TLS")

	default:
		appLogger.Println("warning: gRPC transport TLS is disabled")
	}

	ingestClient, err := client.NewIngestClient()
	if err != nil {
		return fmt.Errorf("failed to initialize ingest client: %w", err)
	}

	serverCtx, cancelServer := context.WithCancelCause(ctx)
	scannerCtx, cancelScanner := context.WithCancelCause(serverCtx)

	var serverWG sync.WaitGroup
	var scannerWG sync.WaitGroup

	defer func() {
		cancelServer(nil)
		cancelScanner(nil)

		serverWG.Wait()
		scannerWG.Wait()

		if err = ingestClient.Close(); err != nil {
			appLogger.Printf("failed to close gRPC connections: %v", err)
		}
	}()

	appLogger.Printf("StackObserver agent starting in %s mode", mode)

	appLogger.Println("authenticating agent with platform")

	err = ingestClient.SendHeartbeat()
	if err != nil {
		if isAuthenticationError(err) {
			return fmt.Errorf("agent authentication failed: %w", err)
		}

		return fmt.Errorf("initial heartbeat failed: %w", err)
	}

	appLogger.Println("agent successfully authenticated")

	if heartbeatInterval <= 0 {
		heartbeatInterval = 60 * time.Second
	}

	submitSBOM := func(target string, data sbom.SBOM) error {
		if serverCtx.Err() != nil {
			return context.Cause(serverCtx)
		}

		targetAbs, err := filepath.Abs(target)
		if err != nil {
			return fmt.Errorf("failed to resolve absolute scan directory: %w", err)
		}

		sbomBytes, err := formatSBOM(data)
		if err != nil {
			return fmt.Errorf("failed to encode SBOM: %w", err)
		}

		if serverCtx.Err() != nil {
			return context.Cause(serverCtx)
		}

		err = ingestClient.SendSBOM(targetAbs, time.Now(), sbomBytes)
		if err != nil {
			return fmt.Errorf("failed to submit SBOM: %w", err)
		}

		appLogger.Printf("successfully submitted SBOM for directory: %s", targetAbs)

		return nil
	}

	scanManager := scanner.NewScanner(scannerCtx)

	if mode == "persistent" {
		serverWG.Go(func() {
			backoff := time.Duration(0)
			backoffIncrement := 5 * time.Second
			maxBackoff := 5 * time.Minute

			appLogger.Printf("heartbeat service started with interval %s", heartbeatInterval)

			for {
				delay := heartbeatInterval + backoff
				jitter := time.Duration(rand.Int63n(int64(delay/10 + 1)))

				timer := time.NewTimer(delay + jitter)

				select {
				case <-serverCtx.Done():
					timer.Stop()
					return
				case <-timer.C:
				}

				err := ingestClient.SendHeartbeat()
				if err != nil {
					if isAuthenticationError(err) {
						cancelServer(fmt.Errorf("agent authentication failed: %w", err))
						return
					}

					backoff = min(backoff+backoffIncrement, maxBackoff)

					appLogger.Printf("failed to send heartbeat: %v, backoff: %s", err, backoff)
				} else {
					backoff = 0
				}
			}
		})

		scannerWG.Go(func() {
			appLogger.Println("scanner workers started")

			scanManager.Run(func(workerID int, target string, data sbom.SBOM, err error) {
				if err != nil {
					appLogger.Printf(
						"scanner worker %d failed to scan %s: %v",
						workerID,
						target,
						err,
					)
					return
				}

				err = submitSBOM(target, data)
				if err != nil {
					appLogger.Printf(
						"scanner worker %d failed to submit SBOM for %s: %v",
						workerID,
						target,
						err,
					)

					if isAuthenticationError(err) {
						cancelServer(err)
					}
				}
			})

			appLogger.Println("scanner workers stopped")
		})

		if initScan {
			for _, dir := range dirs {
				scanManager.Enqueue(dir)

				appLogger.Printf("enqueued initial scan for directory: %s", dir)
			}
		}

		// Periodically enqueue configured directories for scanning.
		scannerWG.Go(func() {
			ticker := time.NewTicker(scanInterval)
			defer ticker.Stop()

			appLogger.Printf("scan scheduler started with interval %s", scanInterval)
			defer appLogger.Println("scan scheduler stopped")

			for {
				select {
				case <-scannerCtx.Done():
					return

				case <-ticker.C:
					for _, dir := range dirs {
						if scannerCtx.Err() != nil {
							return
						}

						scanManager.Enqueue(dir)

						appLogger.Printf("enqueued scheduled scan for directory: %s", dir)
					}
				}
			}
		})
	}

	if mode == "oneshot" {
		for _, dir := range dirs {
			scannerWG.Go(func() {
				appLogger.Printf("initiating scan of directory: %s", dir)

				data, err := scanner.Scan(scannerCtx, dir)
				if err != nil {
					appLogger.Printf("failed to scan directory %s: %v", dir, err)
					return
				}

				if err := submitSBOM(dir, data); err != nil {
					appLogger.Printf("failed to submitSBOM: %v", err)
				}
			})
		}

		scannerWG.Wait()
	}

	if mode == "persistent" {
		<-serverCtx.Done()

		cause := context.Cause(serverCtx)
		if cause != nil && cause != context.Canceled {
			return cause
		}

		appLogger.Println("agent shutdown requested")
	}

	return nil
}

func isAuthenticationError(err error) bool {
	code := status.Code(err)

	return code == codes.Unauthenticated || code == codes.PermissionDenied
}

func formatSBOM(s sbom.SBOM) ([]byte, error) {
	bytes, err := format.Encode(s, syftjson.NewFormatEncoder())
	if err != nil {
		return nil, err
	}

	return bytes, nil
}

func newLogger(logPath string, writeStdout bool, flag int) (*log.Logger, *os.File, error) {
	dir := filepath.Dir(
		logPath,
	)

	if dir != "." {
		if err := os.MkdirAll(
			dir,
			0o755,
		); err != nil {
			return nil,
				nil,
				err
		}
	}

	file, err := os.OpenFile(
		logPath,
		os.O_CREATE|
			os.O_WRONLY|
			os.O_APPEND,
		0o600,
	)
	if err != nil {
		return nil,
			nil,
			err
	}

	var writer io.Writer = file

	if writeStdout {
		writer = io.MultiWriter(
			file,
			os.Stdout,
		)
	}

	logger := log.New(
		writer,
		"",
		flag,
	)

	return logger,
		file,
		nil
}
