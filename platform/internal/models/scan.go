package models

import (
	"encoding/json"
	"stack-observer-platform/internal/repository"
	"time"
)

type Scan struct {
	ID                 string          `json:"id"`
	SbomID             string          `json:"sbom_id"`
	PackageCount       int64           `json:"package_count"`
	VulnerabilityCount int64           `json:"vulnerability_count"`
	Ignored            json.RawMessage `json:"ignored"`
	Content            json.RawMessage `json:"content"`
	ScannedAt          time.Time       `json:"scanned_at"`
}

type ScanRow struct {
	ID                 string          `json:"id"`
	SbomID             string          `json:"sbom_id"`
	PackageCount       int64           `json:"package_count"`
	VulnerabilityCount int64           `json:"vulnerability_count"`
	Ignored            json.RawMessage `json:"ignored"`
	Content            json.RawMessage `json:"content"`
	ScannedAt          time.Time       `json:"scanned_at"`
	TotalRows          int64           `json:"total_rows"`
}

func NewScan(scan repository.Scan) Scan {
	return Scan{
		ID:                 scan.ID,
		SbomID:             scan.SbomID,
		PackageCount:       scan.PackageCount,
		VulnerabilityCount: scan.VulnerabilityCount,
		Ignored:            json.RawMessage(scan.Ignored),
		Content:            json.RawMessage(scan.Content),
		ScannedAt:          scan.ScannedAt.UTC(),
	}
}

func NewScanRow(scan repository.ListScansRow) ScanRow {
	return ScanRow{
		ID:                 scan.ID,
		SbomID:             scan.SbomID,
		PackageCount:       scan.PackageCount,
		VulnerabilityCount: scan.VulnerabilityCount,
		Ignored:            json.RawMessage(scan.Ignored),
		Content:            json.RawMessage(scan.Content),
		ScannedAt:          scan.ScannedAt.UTC(),
		TotalRows:          scan.TotalRows,
	}
}
