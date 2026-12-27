// Package users handles user based requests from the API
package users

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"stack-observer-platform/internal/auth"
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
	mux.HandleFunc("GET /api/users/me", h.UserInfo)
}

func (h *Handler) UserInfo(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.GetUserID(r.Context())
	if !ok {
		http.Error(w, "missing user ID", http.StatusBadRequest)
		return
	}

	user, err := h.queries.GetUserByID(r.Context(), userID)
	if err != nil {
		http.Error(w, "failed to retrieve user information", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(user)
	if err != nil {
		http.Error(w, "failed to retrieve user information", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}
