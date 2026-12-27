package auth

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"stack-observer-platform/internal/repository"
	"strings"
)

type contextKey string

const (
	claimsKey contextKey = "oidc_claims"
	userIDKey contextKey = "user_id"
)

func GetUserIDKey() string {
	return string(userIDKey)
}

func (h *Handler) OIDCMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rawToken, err := getAccessToken(r)
		if err != nil {
			http.Error(w, "missing or invalid token", http.StatusUnauthorized)
			return
		}

		token, err := h.authProvider.Verifier.Verify(r.Context(), rawToken)
		if err != nil {
			http.Error(w, "invalid token", http.StatusUnauthorized)
			return
		}

		var claims struct {
			OIDCClaims
			Type string `json:"typ"`
		}

		if err = token.Claims(&claims); err != nil {
			http.Error(w, "invalid token claims", http.StatusUnauthorized)
			return
		}

		if claims.Type != "Bearer" {
			http.Error(w, "invalid token type", http.StatusUnauthorized)
			return
		}

		if token.Subject == "" {
			http.Error(w, "invalid token subject", http.StatusUnauthorized)
			return
		}

		userID, err := h.queries.AuthenticateUser(
			r.Context(),
			repository.AuthenticateUserParams{
				OidcIssuer:  token.Issuer,
				OidcSubject: token.Subject,
			},
		)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}

			http.Error(w, "failed to authenticate user", http.StatusInternalServerError)
			return
		}

		ctx := context.WithValue(r.Context(), claimsKey, claims.OIDCClaims)
		ctx = context.WithValue(ctx, userIDKey, userID)

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func getAccessToken(r *http.Request) (string, error) {
	authHeader := r.Header.Get("Authorization")

	if authHeader != "" {
		scheme, token, ok := strings.Cut(authHeader, " ")

		if !ok || !strings.EqualFold(scheme, "Bearer") || token == "" {
			return "", fmt.Errorf("invalid authorization header")
		}

		return token, nil
	}

	cookie, err := r.Cookie("access_token")
	if err != nil || cookie.Value == "" {
		return "", fmt.Errorf("missing access token")
	}

	return cookie.Value, nil
}

func GetUserID(ctx context.Context) (string, bool) {
	userID, ok := ctx.Value(userIDKey).(string)

	return userID, ok
}

func GetOIDCClaims(ctx context.Context) (OIDCClaims, bool) {
	claims, ok := ctx.Value(claimsKey).(OIDCClaims)

	return claims, ok
}
