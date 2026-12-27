// Package agents handles the API calls in relation to agents
package agents

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"stack-observer-platform/internal/models"
	"stack-observer-platform/internal/repository"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

type Handler struct {
	Queries *repository.Queries
	DB      *sql.DB
}

func NewHandler(q *repository.Queries, db *sql.DB) *Handler {
	return &Handler{
		Queries: q,
		DB:      db,
	}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/agents", h.ListAgents)
	mux.HandleFunc("GET /api/agents/{agentId}", h.ListAgent)
	mux.HandleFunc("POST /api/agents", h.RegisterAgent)
	mux.HandleFunc("PUT /api/agents/{agentId}", h.UpdateAgentRecord)
	mux.HandleFunc("DELETE /api/agents/{agentId}", h.DeleteAgent)

	mux.HandleFunc("POST /api/agents/{agentId}/generate-token", h.GenerateAgentToken)
}

func (h *Handler) ListAgents(w http.ResponseWriter, r *http.Request) {
	var page, limit int64 = 1, 10
	var filter string

	if value := r.URL.Query().Get("page"); value != "" {
		parsed, err := strconv.Atoi(value)
		if err != nil || parsed < 1 {
			http.Error(w, "Invalid page number", http.StatusBadRequest)
			return
		}

		page = int64(parsed)
	}

	if value := r.URL.Query().Get("limit"); value != "" {
		parsed, err := strconv.Atoi(value)
		if err != nil || parsed < 1 {
			http.Error(w, "Invalid page limit", http.StatusBadRequest)
			return
		}

		limit = int64(parsed)
	}

	filter = r.URL.Query().Get("filter")

	agentsRaw, err := h.Queries.ListAgents(r.Context(), repository.ListAgentsParams{
		Limit:  limit,
		Offset: limit * (page - 1),
		Filter: sql.NullString{
			String: filter,
			Valid:  true,
		},
	})
	if err != nil {
		http.Error(w, "failed to retrieve agents", http.StatusInternalServerError)
		return
	}

	var agents []models.AgentRow
	for _, agent := range agentsRaw {
		agents = append(agents, models.NewAgentRow(agent))
	}

	jsonData, err := json.Marshal(agents)
	if err != nil {
		http.Error(w, "failed to retrieve agents", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) ListAgent(w http.ResponseWriter, r *http.Request) {
	agentID := r.PathValue("agentId")

	agentRaw, err := h.Queries.ListAgent(r.Context(), agentID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "agent not found", http.StatusNotFound)
			return
		}
		http.Error(w, "failed to retrieve agent", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(models.NewAgent(agentRaw))
	if err != nil {
		http.Error(w, "failed to retrieve agent", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) RegisterAgent(w http.ResponseWriter, r *http.Request) {
	defer r.Body.Close()

	var payload models.RegisterAgentRequest
	err := json.NewDecoder(r.Body).Decode(&payload)
	if err != nil {
		http.Error(w, fmt.Sprintf("invalid json payload: %v", err), http.StatusBadRequest)
		return
	}

	payload.Name = strings.TrimSpace(payload.Name)

	if payload.Name == "" || len(payload.Name) > 64 {
		http.Error(w, "agent name must be between 1 and 64 bytes", http.StatusBadRequest)
		return
	}

	token, err := generateSecureToken()
	if err != nil {
		http.Error(w, "failed to register agent", http.StatusInternalServerError)
		return
	}

	tokenHash := sha256.Sum256([]byte(token))

	id, err := h.Queries.RegisterAgent(r.Context(), repository.RegisterAgentParams{
		ID:        uuid.NewString(),
		Name:      payload.Name,
		TokenHash: hex.EncodeToString(tokenHash[:]),
		Enabled:   payload.Enabled,
	})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "an agent with this name already exists", http.StatusConflict)
			return
		}

		http.Error(w, "failed to register agent", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(models.RegisterAgentResponse{
		ID:    id,
		Token: token,
	})
	if err != nil {
		http.Error(w, "failed to register agent", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusCreated)

	w.Write(jsonData)
}

func (h *Handler) UpdateAgentRecord(w http.ResponseWriter, r *http.Request) {
	agentID := r.PathValue("agentId")

	defer r.Body.Close()

	var payload models.UpdateAgentRequest
	err := json.NewDecoder(r.Body).Decode(&payload)
	if err != nil {
		http.Error(w, fmt.Sprintf("invalid json payload: %v", err), http.StatusBadRequest)
		return
	}

	tx, err := h.DB.BeginTx(r.Context(), nil)
	if err != nil {
		http.Error(w, "failed to begin transaction", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	queries := h.Queries.WithTx(tx)

	_, err = queries.ListAgent(r.Context(), agentID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "agent not found", http.StatusNotFound)
			return
		}

		http.Error(w, "failed to retrieve agent", http.StatusInternalServerError)
		return
	}

	agentRow, err := queries.UpdateAgentRecord(r.Context(), repository.UpdateAgentRecordParams{
		ID:      agentID,
		Name:    payload.Name,
		Enabled: payload.Enabled,
	})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "an agent with this name already exists", http.StatusConflict)
			return
		}

		http.Error(w, "failed to update agent", http.StatusInternalServerError)
		return
	}

	var mode *string
	if agentRow.Mode.Valid {
		mode = &agentRow.Mode.String
	}

	var lastSeen *time.Time
	if agentRow.LastSeen.Valid {
		seen := agentRow.LastSeen.Time.UTC()
		lastSeen = &seen
	}

	jsonData, err := json.Marshal(models.UpdateAgentResponse{
		Name:      agentRow.Name,
		Mode:      mode,
		Version:   agentRow.Version.String,
		Enabled:   agentRow.Enabled,
		CreatedAt: agentRow.CreatedAt.UTC(),
		LastSeen:  lastSeen,
	})
	if err != nil {
		http.Error(w, "failed to update agent", http.StatusInternalServerError)
		return
	}

	if err := tx.Commit(); err != nil {
		http.Error(w, "failed to commit transaction", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) DeleteAgent(w http.ResponseWriter, r *http.Request) {
	agentID := r.PathValue("agentId")

	tx, err := h.DB.BeginTx(r.Context(), nil)
	if err != nil {
		http.Error(w, "failed to begin transaction", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	queries := h.Queries.WithTx(tx)

	_, err = queries.ListAgent(r.Context(), agentID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "agent not found", http.StatusNotFound)
			return
		}

		http.Error(w, "failed to retrieve agent", http.StatusInternalServerError)
		return
	}

	affectedRows, err := queries.DeleteAgent(r.Context(), agentID)
	if err != nil {
		http.Error(w, "failed to delete agent", http.StatusInternalServerError)
		return
	}

	if affectedRows == 0 {
		http.Error(w, "cannot delete agent with associated SBOMs", http.StatusConflict)
		return
	}

	if err := tx.Commit(); err != nil {
		http.Error(w, "failed to commit transaction", http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) GenerateAgentToken(w http.ResponseWriter, r *http.Request) {
	agentID := r.PathValue("agentId")

	token, err := generateSecureToken()
	if err != nil {
		http.Error(w, "failed to generate new agent token", http.StatusInternalServerError)
		return
	}

	tokenHash := sha256.Sum256([]byte(token))

	affectedRows, err := h.Queries.UpdateAgentToken(r.Context(), repository.UpdateAgentTokenParams{
		ID:        agentID,
		TokenHash: hex.EncodeToString(tokenHash[:]),
	})
	if err != nil {
		http.Error(w, "failed to generate new agent token", http.StatusInternalServerError)
		return
	}

	if affectedRows == 0 {
		http.Error(w, "agent not found", http.StatusNotFound)
		return
	}

	jsonData, err := json.Marshal(models.GenerateAgentTokenResponse{
		Token: token,
	})
	if err != nil {
		http.Error(w, "failed to generate new agent token", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}
