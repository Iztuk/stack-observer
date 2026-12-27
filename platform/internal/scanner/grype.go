// Package scanner handles software vulnerability analysis.
package scanner

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"stack-observer-platform/internal/repository"
	"time"

	"github.com/anchore/grype/grype"
	"github.com/anchore/grype/grype/match"
	"github.com/anchore/grype/grype/matcher"
	"github.com/anchore/grype/grype/pkg"
	grypemodels "github.com/anchore/grype/grype/presenter/models"
	"github.com/anchore/grype/grype/vulnerability"
	"github.com/google/uuid"
)

type Scanner struct {
	provider vulnerability.Provider
	status   *vulnerability.ProviderStatus
	db       *sql.DB
	queries  *repository.Queries
}

func NewScanner(provider vulnerability.Provider, status *vulnerability.ProviderStatus, db *sql.DB, q *repository.Queries) *Scanner {
	return &Scanner{
		provider: provider,
		status:   status,
		db:       db,
		queries:  q,
	}
}

func (s *Scanner) Scan(ctx context.Context, sbomID string, sbomData []byte) error {
	if len(sbomData) == 0 {
		return fmt.Errorf("SBOM cannot be empty")
	}

	reader := bytes.NewReader(sbomData)

	packages, pkgContext, _, err := pkg.ProvideFromReader(reader, pkg.ProviderConfig{})
	if err != nil {
		return fmt.Errorf("failed to decode SBOM: %w", err)
	}

	vulnerabilityMatcher := grype.VulnerabilityMatcher{
		VulnerabilityProvider: s.provider,
		Matchers:              matcher.NewDefaultMatchers(matcher.Config{}),
		NormalizeByCVE:        true,
	}

	if exclusionProvider, ok := s.provider.(match.ExclusionProvider); ok {
		vulnerabilityMatcher.ExclusionProvider = exclusionProvider
	}

	matches, ignored, err := vulnerabilityMatcher.FindMatchesContext(ctx, packages, pkgContext)
	if err != nil {
		return fmt.Errorf("failed to match vulnerabilities: %w", err)
	}

	sortedMatches := matches.Sorted()

	ignoredData, err := json.Marshal(ignored)
	if err != nil {
		return fmt.Errorf("failed to encode ignored vulnerabilities: %w", err)
	}

	contentData, err := json.Marshal(sortedMatches)
	if err != nil {
		return fmt.Errorf("failed to encode vulnerability matches: %w", err)
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	queries := s.queries.WithTx(tx)

	// Retrieve the agent and scan target associated with the SBOM.
	sbomRecord, err := queries.GetSBOMScanTarget(ctx, sbomID)
	if err != nil {
		return fmt.Errorf("failed to retrieve SBOM %s: %w", sbomID, err)
	}

	scanID := uuid.NewString()

	// Preserve the historical scan results.
	err = queries.SaveScan(ctx, repository.SaveScanParams{
		ID:                 scanID,
		SbomID:             sbomID,
		PackageCount:       int64(len(packages)),
		VulnerabilityCount: int64(matches.Count()),
		Ignored:            ignoredData,
		Content:            contentData,
		ScannedAt:          time.Now().UTC(),
	})
	if err != nil {
		return fmt.Errorf("failed to save scan: %w", err)
	}

	// Determine whether this SBOM represents the latest scanned inventory.
	latestSBOMID, err := queries.GetLatestScannedSBOMID(
		ctx,
		repository.GetLatestScannedSBOMIDParams{
			AgentID:    sbomRecord.AgentID,
			ScanTarget: sbomRecord.ScanTarget,
			SbomID:     sbomID,
		},
	)
	if err != nil {
		return fmt.Errorf("failed to retrieve latest scanned SBOM: %w", err)
	}

	// Only the latest inventory should update active vulnerability findings.
	if latestSBOMID == sbomID {
		for _, m := range sortedMatches {
			packageID, err := queries.GetSBOMPackageID(ctx, repository.GetSBOMPackageIDParams{
				SbomID:  sbomID,
				Name:    m.Package.Name,
				Version: m.Package.Version,
				Type:    string(m.Package.Type),
				Language: sql.NullString{
					String: string(m.Package.Language),
					Valid:  true,
				},
				Purl: sql.NullString{
					String: m.Package.PURL,
					Valid:  true,
				},
			})
			if err != nil {
				return fmt.Errorf(
					"failed to retrieve package %s for SBOM %s: %w",
					m.Package.Name,
					sbomID,
					err,
				)
			}

			metadata := m.Vulnerability.Metadata

			hasMetadata := metadata != nil

			if metadata == nil {
				metadata = &vulnerability.Metadata{
					ID:        m.Vulnerability.ID,
					Namespace: m.Vulnerability.Namespace,
					Severity:  "Unknown",
				}
			}

			vuln := grypemodels.NewVulnerability(
				m.Vulnerability,
				metadata,
				pkg.VersionFormat(m.Package),
			)

			finding := repository.SaveVulnFindingParams{
				ID:              uuid.NewString(),
				AgentID:         sbomRecord.AgentID,
				ScanID:          scanID,
				ScanTarget:      sbomRecord.ScanTarget,
				PackageID:       packageID,
				VulnerabilityID: m.Vulnerability.ID,
				Namespace:       m.Vulnerability.Namespace,
				DataSource:      vuln.DataSource,
				Severity:        vuln.Severity,
				Description: sql.NullString{
					String: vuln.Description,
					Valid:  vuln.Description != "",
				},
				Risk: sql.NullFloat64{
					Float64: vuln.Risk,
					Valid:   hasMetadata,
				},
			}

			fields := []struct {
				name   string
				value  any
				target *string
			}{
				{"urls", vuln.URLs, &finding.Urls},
				{"cvss", vuln.Cvss, &finding.Cvss},
				{"epss", vuln.EPSS, &finding.Epss},
				{"known_exploited", vuln.KnownExploited, &finding.KnownExploited},
				{"cwes", vuln.CWEs, &finding.Cwes},
				{"advisories", vuln.Advisories, &finding.Advisories},
				{"fix", vuln.Fix, &finding.Fix},
			}

			for _, field := range fields {
				data, err := json.Marshal(field.value)
				if err != nil {
					return fmt.Errorf(
						"failed to encode %s for vulnerability %s: %w",
						field.name,
						m.Vulnerability.ID,
						err,
					)
				}

				if string(data) == "null" {
					data = []byte("[]")
				}

				*field.target = string(data)
			}

			// Insert a new finding or update an existing finding.
			err = queries.SaveVulnFinding(ctx, finding)
			if err != nil {
				return fmt.Errorf(
					"failed to save vulnerability finding %s for package %s: %w",
					m.Vulnerability.ID,
					m.Package.Name,
					err,
				)
			}
		}

		// Mark previously detected findings that were not rediscovered.
		err = queries.MarkMissingVulnFindings(
			ctx,
			repository.MarkMissingVulnFindingsParams{
				AgentID:    sbomRecord.AgentID,
				ScanTarget: sbomRecord.ScanTarget,
				ScanID:     scanID,
			},
		)
		if err != nil {
			return fmt.Errorf(
				"failed to reconcile vulnerability findings for SBOM %s: %w",
				sbomID,
				err,
			)
		}
	}

	// Complete the SBOM after persisting the scan and applicable findings.
	rows, err := queries.CompleteSBOM(ctx, sbomID)
	if err != nil {
		return fmt.Errorf("failed to update SBOM %s: %w", sbomID, err)
	}

	if rows != 1 {
		return fmt.Errorf(
			"failed to update SBOM %s: expected 1 affected row, got %d",
			sbomID,
			rows,
		)
	}

	err = tx.Commit()
	if err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	return nil
}

func (s *Scanner) Close() error {
	return s.provider.Close()
}
