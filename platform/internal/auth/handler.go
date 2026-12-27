// Package auth handles authentication workflows for the platform.
package auth

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"stack-observer-platform/internal/models"
	"stack-observer-platform/internal/repository"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/google/uuid"
	"github.com/spf13/viper"
	"golang.org/x/oauth2"
)

type Handler struct {
	authProvider AuthProvider
	queries      *repository.Queries
	db           *sql.DB
}

func NewHandler(ctx context.Context, q *repository.Queries, db *sql.DB) (*Handler, error) {
	h := &Handler{
		queries: q,
		db:      db,
	}

	err := h.initializeAuthProvider(ctx)
	if err != nil {
		return nil, err
	}

	return h, nil
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/auth/config", h.AuthConfig)
	mux.HandleFunc("GET /api/auth/login", h.UserLogin)
	mux.HandleFunc("GET /api/auth/oidc-callback", h.OIDCCallback)
	mux.HandleFunc("POST /api/auth/refresh", h.RefreshToken)
}

func (h *Handler) AuthConfig(w http.ResponseWriter, r *http.Request) {
	config := models.AuthConfigResponse{
		Enabled: viper.GetBool("auth.enabled"),
	}

	jsonData, err := json.Marshal(config)
	if err != nil {
		http.Error(w, "failed to retrieve authentication configuration", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) UserLogin(w http.ResponseWriter, r *http.Request) {
	state, err := randString(16)
	if err != nil {
		http.Error(w, "failed to authenticate user", http.StatusInternalServerError)
		return
	}

	nonce, err := randString(16)
	if err != nil {
		http.Error(w, "failed to authenticate user", http.StatusInternalServerError)
		return
	}

	verifier := oauth2.GenerateVerifier()

	setCallbackCookie(w, r, "state", state)
	setCallbackCookie(w, r, "nonce", nonce)
	setCallbackCookie(w, r, "verifier", verifier)

	http.Redirect(w, r, h.authProvider.Config.AuthCodeURL(state, oidc.Nonce(nonce), oauth2.S256ChallengeOption(verifier)), http.StatusFound)
}

func (h *Handler) OIDCCallback(w http.ResponseWriter, r *http.Request) {
	state, err := r.Cookie("state")
	if err != nil {
		http.Error(w, "state not found", http.StatusBadRequest)
		return
	}
	if r.URL.Query().Get("state") != state.Value {
		http.Error(w, "state did not match", http.StatusBadRequest)
		return
	}

	verifier, err := r.Cookie("verifier")
	if err != nil || verifier.Value == "" {
		http.Error(w, "invalid authentication request", http.StatusBadRequest)
		return
	}

	oauth2Token, err := h.authProvider.Config.Exchange(r.Context(), r.URL.Query().Get("code"), oauth2.VerifierOption(verifier.Value))
	if err != nil {
		http.Error(w, fmt.Sprintf("failed to exchange token: %v", err), http.StatusInternalServerError)
		return
	}

	rawIDToken, ok := oauth2Token.Extra("id_token").(string)
	if !ok {
		http.Error(w, "no id_token field in oauth2 token", http.StatusInternalServerError)
		return
	}

	idToken, err := h.authProvider.Verifier.Verify(r.Context(), rawIDToken)
	if err != nil {
		http.Error(w, fmt.Sprintf("failed to verify id token: %v", err), http.StatusInternalServerError)
		return
	}

	nonce, err := r.Cookie("nonce")
	if err != nil {
		http.Error(w, "nonce not found", http.StatusBadRequest)
		return
	}
	if idToken.Nonce != nonce.Value {
		http.Error(w, "nonce did not match", http.StatusBadRequest)
		return
	}

	var claims OIDCClaims
	if err = idToken.Claims(&claims); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	_, err = h.queries.UpsertUser(r.Context(), repository.UpsertUserParams{
		UserID:      uuid.NewString(),
		Username:    claims.Username,
		FirstName:   claims.FirstName,
		LastName:    claims.LastName,
		OidcIssuer:  idToken.Issuer,
		OidcSubject: idToken.Subject,
	})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}

		http.Error(w, "failed to provision user", http.StatusInternalServerError)
		return
	}

	setTokenCookies(w, oauth2Token)

	w.Header().Set("Cache-Control", "no-store")

	http.Redirect(w, r, "/", http.StatusSeeOther)
}

func (h *Handler) RefreshToken(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("refresh_token")
	if err != nil || cookie.Value == "" {
		http.Error(w, "missing refresh token", http.StatusUnauthorized)
		return
	}

	token := &oauth2.Token{
		RefreshToken: cookie.Value,
	}

	token, err = h.authProvider.Config.
		TokenSource(r.Context(), token).
		Token()

	if err != nil {
		http.Error(w, "failed to refresh token", http.StatusUnauthorized)
		return
	}

	setTokenCookies(w, token)

	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNoContent)
}
