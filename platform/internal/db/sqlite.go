// Package db handles application database initialization.
package db

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"io/fs"
	"log"
	"net/url"
	"os"
	"path/filepath"

	_ "github.com/glebarez/go-sqlite"
	"github.com/pressly/goose/v3"
)

//go:embed migrations/*.sql
var migrations embed.FS

func InitSQLiteDatabase(dbPath string) (*sql.DB, error) {
	if dbPath == "" {
		return nil, fmt.Errorf("database path cannot be empty")
	}

	absolutePath, err := filepath.Abs(dbPath)
	if err != nil {
		return nil, fmt.Errorf(
			"failed to resolve database path: %w",
			err,
		)
	}

	if err = os.MkdirAll(
		filepath.Dir(absolutePath),
		0o750,
	); err != nil {
		return nil, fmt.Errorf(
			"failed to create database directory: %w",
			err,
		)
	}

	params := url.Values{}

	params.Add("_pragma", "busy_timeout(5000)")
	params.Add("_pragma", "foreign_keys(1)")
	params.Add("_pragma", "synchronous(FULL)")

	dsn := url.URL{
		Scheme:   "file",
		Path:     absolutePath,
		RawQuery: params.Encode(),
	}

	db, err := sql.Open("sqlite", dsn.String())
	if err != nil {
		return nil, fmt.Errorf("failed to open sqlite database: %w", err)
	}

	// Configure the connection pool.
	db.SetMaxOpenConns(1)
	db.SetMaxIdleConns(1)
	db.SetConnMaxLifetime(0)
	db.SetConnMaxIdleTime(0)

	// Verify the database connection.
	if err := db.Ping(); err != nil {
		db.Close()

		return nil, fmt.Errorf(
			"failed to connect to sqlite database: %w",
			err,
		)
	}

	// Apply pending database migrations.
	if err := runMigrations(db); err != nil {
		db.Close()

		return nil, fmt.Errorf(
			"failed to run database migrations: %w",
			err,
		)
	}

	log.Printf(
		"SQLite database initialized: %s",
		absolutePath,
	)

	return db, nil
}

func runMigrations(db *sql.DB) error {
	migrationFS, err := fs.Sub(
		migrations,
		"migrations",
	)
	if err != nil {
		return fmt.Errorf(
			"failed to access embedded migrations: %w",
			err,
		)
	}

	provider, err := goose.NewProvider(
		goose.DialectSQLite3,
		db,
		migrationFS,
	)
	if err != nil {
		return fmt.Errorf(
			"failed to create migration provider: %w",
			err,
		)
	}

	results, err := provider.Up(
		context.Background(),
	)
	if err != nil {
		return fmt.Errorf(
			"failed to apply migrations: %w",
			err,
		)
	}

	for _, result := range results {
		log.Printf(
			"Applied migration: %v",
			result,
		)
	}

	if len(results) == 0 {
		log.Println("Database migrations are up to date")
	}

	return nil
}
