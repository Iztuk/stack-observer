// Package sboms handles the API calls in relation to sboms.
package sboms

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"stack-observer-platform/internal/models"
	"stack-observer-platform/internal/repository"
	"strconv"
	"time"
)

type Handler struct {
	Queries *repository.Queries
}

func NewHandler(q *repository.Queries) *Handler {
	return &Handler{
		Queries: q,
	}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/sboms", h.ListSboms)
	mux.HandleFunc("GET /api/sboms/{sbomId}", h.ListSbom)
	mux.HandleFunc("GET /api/sboms/queue-summary", h.GetQueueSummary)
}

func (h *Handler) ListSboms(w http.ResponseWriter, r *http.Request) {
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

	sbomsRaw, err := h.Queries.ListSBOMs(r.Context(), repository.ListSBOMsParams{
		Limit:  limit,
		Offset: limit * (page - 1),
		Filter: sql.NullString{
			String: filter,
			Valid:  true,
		},
	})
	if err != nil {
		http.Error(w, "failed to retrieve SBOMs", http.StatusInternalServerError)
		return
	}

	var sboms []models.SBOMRow
	for _, sbom := range sbomsRaw {
		sboms = append(sboms, models.NewSBOMRow(sbom))
	}

	jsonData, err := json.Marshal(sboms)
	if err != nil {
		http.Error(w, "failed to retrieve SBOMs", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) ListSbom(w http.ResponseWriter, r *http.Request) {
	sbomID := r.PathValue("sbomId")

	sbomRaw, err := h.Queries.ListSBOM(r.Context(), sbomID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "SBOM not found", http.StatusNotFound)
			return
		}
		http.Error(w, "failed to retrieve SBOM", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(models.NewSBOM(sbomRaw))
	if err != nil {
		http.Error(w, "failed to retrieve SBOM", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) GetQueueSummary(w http.ResponseWriter, r *http.Request) {
	var days int64
	if value := r.URL.Query().Get("days"); value != "" {
		parsed, err := strconv.Atoi(value)
		if err != nil || parsed < 1 {
			http.Error(w, "Invalid days range", http.StatusBadRequest)
			return
		}

		days = int64(parsed)
	}

	now := time.Now().UTC()
	startOfToday := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	timeFrame := startOfToday
	if days > 0 {
		timeFrame = startOfToday.AddDate(0, 0, 1-int(days))
	}

	queueSummary, err := h.Queries.ScanningQueueSummary(r.Context(), timeFrame.Format("2006-01-02 15:04:05"))
	if err != nil {
		http.Error(w, "failed to retrieve scanning queue summary", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(queueSummary)
	if err != nil {
		http.Error(w, "failed to retrieve scanning queue summary", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}
