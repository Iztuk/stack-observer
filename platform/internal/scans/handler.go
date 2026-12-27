// Package scans handles the API calls in relation to scans
package scans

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
	mux.HandleFunc("GET /api/scans", h.ListScans)
	mux.HandleFunc("GET /api/scans/{scanId}", h.ListScan)
	mux.HandleFunc("GET /api/scans/vulnerabilities", h.ListVulnerabilities)
}

func (h *Handler) ListScans(w http.ResponseWriter, r *http.Request) {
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

	scansRaw, err := h.Queries.ListScans(r.Context(), repository.ListScansParams{
		Limit:  limit,
		Offset: limit * (page - 1),
		Filter: sql.NullString{
			String: filter,
			Valid:  true,
		},
	})
	if err != nil {
		http.Error(w, "failed to retrieve scans", http.StatusInternalServerError)
		return
	}

	var scans []models.ScanRow
	for _, scan := range scansRaw {
		scans = append(scans, models.NewScanRow(scan))
	}

	jsonData, err := json.Marshal(scans)
	if err != nil {
		http.Error(w, "failed to retrieve scans", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) ListScan(w http.ResponseWriter, r *http.Request) {
	scanID := r.PathValue("scanId")

	scanRaw, err := h.Queries.ListScan(r.Context(), scanID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "scan not found", http.StatusNotFound)
			return
		}
		http.Error(w, "failed to retrieve scan", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(models.NewScan(scanRaw))
	if err != nil {
		http.Error(w, "failed to retrieve scan", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) ListVulnerabilities(w http.ResponseWriter, r *http.Request) {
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

	vulns, err := h.Queries.VulnerabilitySummaryDateRange(r.Context(), timeFrame.Format("2006-01-02 15:04:05"))
	if err != nil {
		http.Error(w, "failed to retrieve vulnerability list", http.StatusInternalServerError)
		return
	}
	for i := range vulns {
		vulns[i].ScannedAt = vulns[i].ScannedAt.UTC()
	}

	jsonData, err := json.Marshal(vulns)
	if err != nil {
		http.Error(w, "failed to retrieve vulnerability list", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}
