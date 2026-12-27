package models

import (
	"stack-observer-platform/internal/repository"
	"time"
)

type PackageSBOMsRow struct {
	ID          string     `json:"id"`
	Agent       Agent      `json:"agent"`
	ScanTarget  string     `json:"scan_target"`
	ReceivedAt  time.Time  `json:"received_at"`
	Status      string     `json:"status"`
	ProcessedAt *time.Time `json:"processed_at"`
	ScanID      *string    `json:"scan_id"`
	TotalRows   int64      `json:"total_rows"`
}

func NewPackageSBOMsRow(packageSBOM repository.ListPackageSBOMsRow) PackageSBOMsRow {
	result := PackageSBOMsRow{
		ID: packageSBOM.ID,
		Agent: NewAgent(repository.ListAgentRow{
			ID:        packageSBOM.Agent.ID,
			Name:      packageSBOM.Agent.Name,
			Mode:      packageSBOM.Agent.Mode,
			Version:   packageSBOM.Agent.Version,
			Enabled:   packageSBOM.Agent.Enabled,
			CreatedAt: packageSBOM.Agent.CreatedAt,
			LastSeen:  packageSBOM.Agent.LastSeen,
		}),
		ScanTarget: packageSBOM.ScanTarget,
		ReceivedAt: packageSBOM.ReceivedAt,
		Status:     packageSBOM.Status,
		TotalRows:  packageSBOM.TotalRows,
	}

	if packageSBOM.ProcessedAt.Valid {
		processedAt := packageSBOM.ProcessedAt.Time.UTC()
		result.ProcessedAt = &processedAt
	}

	if packageSBOM.ScanID.Valid {
		result.ScanID = &packageSBOM.ScanID.String
	}

	return result
}
