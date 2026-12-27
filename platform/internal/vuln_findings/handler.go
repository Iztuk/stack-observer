// Package vulnfindings handles API calls in relation to vulnerability findings within packages.
package vulnfindings

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"stack-observer-platform/internal/repository"
)

type Handler struct {
	queries *repository.Queries
	db      *sql.DB
}

func NewHandler(q *repository.Queries, db *sql.DB) *Handler {
	return &Handler{
		queries: q,
		db:      db,
	}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/vulnerability/findings/severity", h.ListVulnFindingsSeverityCount)
}

func (h *Handler) ListVulnFindingsSeverityCount(w http.ResponseWriter, r *http.Request) {
	packageID := r.URL.Query().Get("packageId")

	counts, err := h.queries.CountVulnsBySeverity(r.Context(), sql.NullString{
		String: packageID,
		Valid:  true,
	})
	if err != nil {
		http.Error(w, "failed to retrieve vulnerability finding counts", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(counts)
	if err != nil {
		http.Error(w, "failed to retrieve vulnerability finding counts", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}
