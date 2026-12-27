// Package server handles server process for platform
package server

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"stack-observer-platform/internal/agents"
	"stack-observer-platform/internal/auth"
	"stack-observer-platform/internal/db"
	"stack-observer-platform/internal/frontend"
	"stack-observer-platform/internal/packages"
	"stack-observer-platform/internal/repository"
	"stack-observer-platform/internal/sboms"
	"stack-observer-platform/internal/scanner"
	"stack-observer-platform/internal/scans"
	"stack-observer-platform/internal/services"
	"stack-observer-platform/internal/users"
	vulnfindings "stack-observer-platform/internal/vuln_findings"
	"stack-observer-proto/ingest"
	"sync"
	"time"

	"github.com/spf13/viper"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
	"google.golang.org/grpc/reflection"
)

func RunServer(ctx context.Context, background bool, logPath string) error {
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

	log.SetOutput(
		appLogger.Writer(),
	)

	appDB, err := db.InitSQLiteDatabase(viper.GetString("database.address"))
	if err != nil {
		return err
	}

	queries := repository.New(appDB)

	// Vulnerability database configuration.
	vulnDBDirectory := viper.GetString("grype.database.directory")
	vulnDBAutoUpdate := viper.GetBool("grype.database.update.auto")
	vulnDBUpdateInterval := viper.GetDuration("grype.database.update.interval")

	if vulnDBUpdateInterval <= 0 {
		vulnDBUpdateInterval = 6 * time.Hour
	}

	vulnDBProvider, vulnDBStatus, err := scanner.InitVulnerabilityDB(
		vulnDBDirectory,
		vulnDBAutoUpdate,
	)
	if err != nil {
		return fmt.Errorf("failed to initialize vulnerability database: %w", err)
	}

	if vulnDBAutoUpdate {
		appLogger.Printf(
			"automatic vulnerability database updates enabled with interval %s",
			vulnDBUpdateInterval,
		)
	} else {
		appLogger.Println("automatic vulnerability database updates disabled")
	}

	workerCtx, cancelWorker := context.WithCancel(ctx)

	var workerWG sync.WaitGroup

	defer func() {
		cancelWorker()
		workerWG.Wait()
	}()

	workerPollInterval := viper.GetDuration("scanner.worker.pollInterval")

	scannerWorker := scanner.NewWorker(
		vulnDBProvider,
		vulnDBStatus,
		appDB,
		queries,
		appLogger,
		workerPollInterval,
	)

	workerWG.Go(func() {
		scannerWorker.Run(
			workerCtx,
			vulnDBDirectory,
			vulnDBAutoUpdate,
			vulnDBUpdateInterval,
		)
	})

	httpTLSEnabled := viper.GetBool("httpServer.tls.enabled")
	grpcTLSEnabled := viper.GetBool("gRPCServer.tls.enabled")
	grpcMutualTLS := viper.GetBool("gRPCServer.tls.mutual")

	if grpcMutualTLS && !grpcTLSEnabled {
		return fmt.Errorf("mutual TLS requires gRPC TLS to be enabled")
	}

	var serverCert tls.Certificate

	if httpTLSEnabled || grpcTLSEnabled {
		serverCert, err = tls.LoadX509KeyPair(
			viper.GetString("tls.cert"),
			viper.GetString("tls.key"),
		)
		if err != nil {
			return fmt.Errorf("failed to load TLS certificate: %w", err)
		}
	}

	grpcListener, err := net.Listen(
		"tcp",
		viper.GetString("gRPCServer.address"),
	)
	if err != nil {
		return fmt.Errorf(
			"failed to create gRPC listener: %w",
			err,
		)
	}
	defer grpcListener.Close()

	var grpcOpts []grpc.ServerOption

	if grpcTLSEnabled {
		grpcTLSConfig := &tls.Config{
			Certificates: []tls.Certificate{serverCert},
			MinVersion:   tls.VersionTLS12,
		}

		if grpcMutualTLS {
			caCert, err := os.ReadFile(viper.GetString("tls.ca"))
			if err != nil {
				return fmt.Errorf("failed to read CA certificate: %w", err)
			}

			caCertPool := x509.NewCertPool()

			if !caCertPool.AppendCertsFromPEM(caCert) {
				return fmt.Errorf("failed to parse CA certificate")
			}

			grpcTLSConfig.ClientCAs = caCertPool
			grpcTLSConfig.ClientAuth = tls.RequireAndVerifyClientCert
		}

		grpcOpts = append(
			grpcOpts,
			grpc.Creds(credentials.NewTLS(grpcTLSConfig)),
		)
	}

	grpcServer := grpc.NewServer(grpcOpts...)
	defer grpcServer.Stop()

	ingest.RegisterIngestServiceServer(
		grpcServer,
		services.NewIngestService(appLogger, queries, appDB),
	)

	reflection.Register(
		grpcServer,
	)

	type serverResult struct {
		name string
		err  error
	}

	serverErr := make(
		chan serverResult,
		2,
	)

	go func() {
		serverErr <- serverResult{
			name: "gRPC",
			err: grpcServer.Serve(
				grpcListener,
			),
		}
	}()

	mux := http.NewServeMux()
	protectedMux := http.NewServeMux()

	frontendHandler, err := frontend.NewHandler()
	if err != nil {
		grpcServer.Stop()

		return fmt.Errorf("failed to initialize frontend: %w", err)
	}

	mux.Handle("/", frontendHandler)

	httpListener, err := net.Listen(
		"tcp",
		viper.GetString("httpServer.address"),
	)
	if err != nil {
		grpcServer.Stop()

		return fmt.Errorf(
			"failed to create HTTP listener: %w",
			err,
		)
	}
	defer httpListener.Close()

	csrf := http.NewCrossOriginProtection()

	for _, origin := range viper.GetStringSlice("auth.origins") {
		if err := csrf.AddTrustedOrigin(origin); err != nil {
			return fmt.Errorf("invalid trusted origin: %v", err)
		}
	}

	httpServer := &http.Server{
		Handler: csrf.Handler(mux),

		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       5 * time.Second,
		WriteTimeout:      0,

		ErrorLog: appLogger,
	}

	if httpTLSEnabled {
		httpServer.TLSConfig = &tls.Config{
			Certificates: []tls.Certificate{serverCert},
			MinVersion:   tls.VersionTLS12,
		}
	}

	sbomsHandler := sboms.NewHandler(queries)
	sbomsHandler.RegisterRoutes(protectedMux)

	packagesHandler := packages.NewHandler(queries, appDB)
	packagesHandler.RegisterRoutes(protectedMux)

	scansHandler := scans.NewHandler(queries)
	scansHandler.RegisterRoutes(protectedMux)

	agentsHandler := agents.NewHandler(queries, appDB)
	agentsHandler.RegisterRoutes(protectedMux)

	vulnFindingsHandler := vulnfindings.NewHandler(queries, appDB)
	vulnFindingsHandler.RegisterRoutes(protectedMux)

	usersHandler := users.NewHandler(queries, appDB)
	usersHandler.RegisterRoutes(protectedMux)

	if viper.GetBool("auth.enabled") {
		authHandler, err := auth.NewHandler(ctx, queries, appDB)
		if err != nil {
			grpcServer.Stop()

			return fmt.Errorf("failed to initialize authentication provider: %w", err)
		}

		authHandler.RegisterRoutes(mux)

		mux.Handle("/api/", authHandler.OIDCMiddleware(protectedMux))

		appLogger.Println("OIDC authentication enabled")
	} else {
		mux.Handle("/api/", protectedMux)

		appLogger.Println("Platform authentication disabled")
	}

	go func() {
		if httpTLSEnabled {
			serverErr <- serverResult{
				name: "HTTPS",
				err:  httpServer.ServeTLS(httpListener, "", ""),
			}

			return
		}

		serverErr <- serverResult{
			name: "HTTP",
			err:  httpServer.Serve(httpListener),
		}
	}()

	if httpTLSEnabled {
		appLogger.Printf(
			"HTTPS dashboard listening on %s",
			httpListener.Addr(),
		)
	} else {
		appLogger.Printf(
			"HTTP dashboard listening on %s",
			httpListener.Addr(),
		)
	}

	switch {
	case grpcMutualTLS:
		appLogger.Printf(
			"gRPC ingest listening on %s (mTLS enabled)",
			grpcListener.Addr(),
		)

	case grpcTLSEnabled:
		appLogger.Printf(
			"gRPC ingest listening on %s (TLS enabled)",
			grpcListener.Addr(),
		)

	default:
		appLogger.Printf(
			"gRPC ingest listening on %s (TLS disabled)",
			grpcListener.Addr(),
		)
	}

	appLogger.Println(
		"StackObserver platform started",
	)

	var runErr error

	select {
	case <-ctx.Done():
		appLogger.Println(
			"shutdown signal received",
		)

	case result := <-serverErr:
		runErr = fmt.Errorf(
			"%s server stopped unexpectedly: %v",
			result.name,
			result.err,
		)

		appLogger.Println(
			runErr,
		)
	}

	shutdownCtx, cancel := context.WithTimeout(
		context.Background(),
		5*time.Second,
	)
	defer cancel()

	if err := httpServer.Shutdown(
		shutdownCtx,
	); err != nil {
		appLogger.Printf(
			"HTTP graceful shutdown failed: %v",
			err,
		)

		if closeErr :=
			httpServer.Close(); closeErr != nil {

			appLogger.Printf(
				"HTTP forced shutdown failed: %v",
				closeErr,
			)
		}
	}

	appLogger.Println(
		"HTTP server stopped",
	)

	stopped := make(
		chan struct{},
	)

	go func() {
		grpcServer.GracefulStop()

		close(
			stopped,
		)
	}()

	select {
	case <-stopped:
		appLogger.Println(
			"gRPC server stopped",
		)

	case <-time.After(
		5 * time.Second,
	):
		appLogger.Println(
			"gRPC shutdown timed out; forcing shutdown",
		)

		grpcServer.Stop()

		<-stopped
	}

	return runErr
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
		0o644,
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
