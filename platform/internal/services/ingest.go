// Package services handles the platform's gRPC services
package services

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"stack-observer-platform/internal/agents"
	"stack-observer-platform/internal/repository"
	"stack-observer-proto/ingest"

	"github.com/google/uuid"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type IngestService struct {
	ingest.UnimplementedIngestServiceServer
	logger  *log.Logger
	queries *repository.Queries
	db      *sql.DB
}

func NewIngestService(logger *log.Logger, queries *repository.Queries, db *sql.DB) *IngestService {
	return &IngestService{
		logger:  logger,
		queries: queries,
		db:      db,
	}
}

func (s *IngestService) SendSBOM(ctx context.Context, req *ingest.SBOMRequest) (*ingest.SBOMResponse, error) {
	if req.GetAgentId() == "" {
		return nil, status.Error(codes.InvalidArgument, "agent ID cannot be empty")
	}

	if len(req.GetAgentToken()) != 43 {
		return nil, status.Error(codes.Unauthenticated, "invalid agent credentials")
	}

	if len(req.GetSbom()) == 0 {
		return nil, status.Error(codes.InvalidArgument, "SBOM cannot be empty")
	}

	if !json.Valid(req.GetSbom()) {
		return nil, status.Error(codes.InvalidArgument, "invalid SBOM json")
	}

	sbomID := uuid.NewString()
	contentHash := sha256.Sum256(req.GetSbom())
	tokenHash := sha256.Sum256([]byte(req.GetAgentToken()))

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		s.logger.Printf("failed to begin transaction: %v", err)
		return nil, status.Error(codes.Internal, "failed to begin transaction")
	}
	defer tx.Rollback()

	queries := s.queries.WithTx(tx)

	agentID, err := queries.AuthenticateAgent(ctx, repository.AuthenticateAgentParams{
		ID:        req.GetAgentId(),
		TokenHash: hex.EncodeToString(tokenHash[:]),
	})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			s.logger.Printf("SBOM submission rejected for agent %s", req.GetAgentId())
			return nil, status.Error(codes.Unauthenticated, "invalid agent credentials or disabled agent")
		}

		s.logger.Printf("failed to authenticate agent %s: %v", req.GetAgentId(), err)
		return nil, status.Error(codes.Internal, "failed to authenticate agent")
	}

	// Decode the packages from the Syft SBOM.
	var document struct {
		Artifacts []struct {
			ID           string          `json:"id"`
			Name         string          `json:"name"`
			Version      string          `json:"version"`
			Type         string          `json:"type"`
			FoundBy      string          `json:"foundBy"`
			Locations    json.RawMessage `json:"locations"`
			Licenses     json.RawMessage `json:"licenses"`
			Language     string          `json:"language"`
			CPEs         json.RawMessage `json:"cpes"`
			PURL         string          `json:"purl"`
			MetadataType string          `json:"metadataType"`
			Metadata     json.RawMessage `json:"metadata"`
		} `json:"artifacts"`
	}

	if err = json.Unmarshal(req.GetSbom(), &document); err != nil {
		s.logger.Printf("failed to decode SBOM from agent %s: %v", agentID, err)
		return nil, status.Error(codes.InvalidArgument, "failed to decode SBOM")
	}

	if document.Artifacts == nil {
		return nil, status.Error(codes.InvalidArgument, "SBOM artifacts array is required")
	}

	// Save the original SBOM.
	err = queries.SaveSBOM(ctx, repository.SaveSBOMParams{
		ID:          sbomID,
		AgentID:     agentID,
		ScanTarget:  req.GetScanTarget(),
		Content:     req.GetSbom(),
		ContentHash: hex.EncodeToString(contentHash[:]),
	})
	if err != nil {
		s.logger.Printf("failed to save SBOM from agent %s: %v", agentID, err)
		return nil, status.Error(codes.Internal, "failed to save SBOM")
	}

	for _, pkg := range document.Artifacts {
		if pkg.ID == "" {
			return nil, status.Error(codes.InvalidArgument, "SBOM package ID cannot be empty")
		}

		// Normalize missing or null JSON arrays.
		locations := pkg.Locations
		if len(locations) == 0 || string(locations) == "null" {
			locations = json.RawMessage("[]")
		}

		licenses := pkg.Licenses
		if len(licenses) == 0 || string(licenses) == "null" {
			licenses = json.RawMessage("[]")
		}

		cpes := pkg.CPEs
		if len(cpes) == 0 || string(cpes) == "null" {
			cpes = json.RawMessage("[]")
		}

		if locations[0] != '[' || licenses[0] != '[' || cpes[0] != '[' {
			return nil, status.Error(codes.InvalidArgument, "invalid SBOM package arrays")
		}

		packageID, err := queries.SavePackage(ctx, repository.SavePackageParams{
			ID:      uuid.NewString(),
			Name:    pkg.Name,
			Version: pkg.Version,
			Type:    pkg.Type,
			Language: sql.NullString{
				String: pkg.Language,
				Valid:  true,
			},
			Purl: sql.NullString{
				String: pkg.PURL,
				Valid:  true,
			},
		})
		if err != nil {
			s.logger.Printf("failed to save package %s for SBOM %s: %v", pkg.Name, sbomID, err)

			return nil, status.Error(codes.Internal, "failed to save SBOM package")
		}

		err = queries.SaveSBOMPackage(ctx, repository.SaveSBOMPackageParams{
			SbomID:    sbomID,
			PackageID: packageID,
		})
		if err != nil {
			s.logger.Printf("failed to save SBOM package %s for SBOM %s: %v", pkg.Name, sbomID, err)

			return nil, status.Error(codes.Internal, "failed to SBOM package")
		}
	}

	if err := tx.Commit(); err != nil {
		s.logger.Printf("failed to commit SBOM transaction: %v", err)
		return nil, status.Error(codes.Internal, "failed to commit SBOM transaction")
	}

	s.logger.Printf(
		"received SBOM %s from agent %s (%d bytes, %d packages)",
		sbomID,
		agentID,
		len(req.GetSbom()),
		len(document.Artifacts),
	)

	return &ingest.SBOMResponse{
		SbomId: sbomID,
	}, nil
}

func (s *IngestService) SendHeartbeat(ctx context.Context, req *ingest.HeartbeatRequest) (*ingest.HeartbeatResponse, error) {
	if req.GetAgentId() == "" {
		return nil, status.Error(codes.InvalidArgument, "agent id cannot be empty")
	}

	if !agents.IsValidToken(req.GetToken()) {
		return nil, status.Error(codes.InvalidArgument, "invalid agent token length")
	}

	tokenHash := sha256.Sum256([]byte(req.GetToken()))

	affectedRows, err := s.queries.UpdateAgentMetadata(ctx, repository.UpdateAgentMetadataParams{
		ID:        req.GetAgentId(),
		TokenHash: hex.EncodeToString(tokenHash[:]),
		Mode: sql.NullString{
			String: req.GetMode(),
			Valid:  true,
		},
		Version: sql.NullString{
			String: req.GetVersion(),
			Valid:  true,
		},
	})
	if err != nil {
		s.logger.Printf("failed to update agent metadata, agent ID: %s", req.GetAgentId())
		return &ingest.HeartbeatResponse{}, err
	}

	if affectedRows == 0 {
		s.logger.Printf("heartbeat rejected, agent ID: %s", req.GetAgentId())
		return nil, status.Error(codes.Unauthenticated, "invalid agent credentials or disabled agent")
	}

	return &ingest.HeartbeatResponse{
		AgentId: req.GetAgentId(),
	}, nil
}
