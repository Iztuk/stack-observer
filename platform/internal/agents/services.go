package agents

import (
	"crypto/rand"
	"encoding/base64"
)

const TokenSize = 32

func generateSecureToken() (string, error) {
	b := make([]byte, TokenSize)

	if _, err := rand.Read(b); err != nil {
		return "", err
	}

	return base64.RawURLEncoding.EncodeToString(b), nil
}

func IsValidToken(token string) bool {
	if len(token) != base64.RawURLEncoding.EncodedLen(TokenSize) {
		return false
	}

	b, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil {
		return false
	}

	return len(b) == TokenSize
}
