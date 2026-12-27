package models

import (
	"encoding/json"
	"time"

	"stack-observer-platform/internal/repository"
)

type SBOM struct {
	ID          string          `json:"id"`
	AgentID     string          `json:"agent_id"`
	ScanTarget  string          `json:"scan_target"`
	Content     json.RawMessage `json:"content"`
	ContentHash string          `json:"content_hash"`
	ReceivedAt  time.Time       `json:"received_at"`
	Status      string          `json:"status"`
	ProcessedAt *time.Time      `json:"processed_at"`
	ScanID      string          `json:"scan_id,omitempty"`
}

type SBOMRow struct {
	ID          string          `json:"id"`
	AgentID     string          `json:"agent_id"`
	AgentName   string          `json:"agent_name"`
	ScanTarget  string          `json:"scan_target"`
	Content     json.RawMessage `json:"content"`
	ContentHash string          `json:"content_hash"`
	ReceivedAt  time.Time       `json:"received_at"`
	Status      string          `json:"status"`
	ProcessedAt *time.Time      `json:"processed_at"`
	TotalRows   int64           `json:"total_rows"`
}

func NewSBOM(sbom repository.ListSBOMRow) SBOM {
	var processedAt *time.Time

	if sbom.ProcessedAt.Valid {
		processed := sbom.ProcessedAt.Time.UTC()
		processedAt = &processed
	}

	return SBOM{
		ID:          sbom.ID,
		AgentID:     sbom.AgentID,
		ScanTarget:  sbom.ScanTarget,
		Content:     json.RawMessage(sbom.Content),
		ContentHash: sbom.ContentHash,
		ReceivedAt:  sbom.ReceivedAt.UTC(),
		Status:      sbom.Status,
		ProcessedAt: processedAt,
		ScanID:      sbom.ScanID.String,
	}
}

func NewSBOMRow(sbom repository.ListSBOMsRow) SBOMRow {
	var processedAt *time.Time

	if sbom.ProcessedAt.Valid {
		processed := sbom.ProcessedAt.Time.UTC()
		processedAt = &processed
	}

	return SBOMRow{
		ID:          sbom.ID,
		AgentID:     sbom.AgentID,
		AgentName:   sbom.AgentName,
		ScanTarget:  sbom.ScanTarget,
		Content:     json.RawMessage(sbom.Content),
		ContentHash: sbom.ContentHash,
		ReceivedAt:  sbom.ReceivedAt.UTC(),
		Status:      sbom.Status,
		ProcessedAt: processedAt,
		TotalRows:   sbom.TotalRows,
	}
}
