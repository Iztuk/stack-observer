package models

import (
	"stack-observer-platform/internal/repository"
	"time"
)

type Agent struct {
	ID        string     `json:"id"`
	Name      string     `json:"name"`
	Mode      *string    `json:"mode"`
	Version   *string    `json:"version"`
	Enabled   bool       `json:"enabled"`
	CreatedAt time.Time  `json:"created_at"`
	LastSeen  *time.Time `json:"last_seen"`
}

type AgentRow struct {
	ID        string     `json:"id"`
	Name      string     `json:"name"`
	Mode      *string    `json:"mode"`
	Version   *string    `json:"version"`
	Enabled   bool       `json:"enabled"`
	CreatedAt time.Time  `json:"created_at"`
	LastSeen  *time.Time `json:"last_seen"`
	TotalRows int64      `json:"total_rows"`
}

type RegisterAgentRequest struct {
	Name    string `json:"name"`
	Enabled bool   `json:"enabled"`
}

type RegisterAgentResponse struct {
	ID    string `json:"id"`
	Token string `json:"token"`
}

type UpdateAgentRequest struct {
	Name    string `json:"name"`
	Enabled bool   `json:"enabled"`
}

type UpdateAgentResponse struct {
	Name      string     `json:"name"`
	Mode      *string    `json:"mode"`
	Version   string     `json:"version"`
	Enabled   bool       `json:"enabled"`
	CreatedAt time.Time  `json:"created_at"`
	LastSeen  *time.Time `json:"last_seen"`
}

type GenerateAgentTokenResponse struct {
	Token string `json:"token"`
}

func NewAgent(agent repository.ListAgentRow) Agent {
	result := Agent{
		ID:        agent.ID,
		Name:      agent.Name,
		Enabled:   agent.Enabled,
		CreatedAt: agent.CreatedAt.UTC(),
	}

	if agent.Version.Valid {
		result.Version = &agent.Version.String
	}

	if agent.LastSeen.Valid {
		lastSeen := agent.LastSeen.Time.UTC()
		result.LastSeen = &lastSeen
	}

	if agent.Mode.Valid {
		result.Mode = &agent.Mode.String
	}

	return result
}

func NewAgentRow(agent repository.ListAgentsRow) AgentRow {
	result := AgentRow{
		ID:        agent.ID,
		Name:      agent.Name,
		Enabled:   agent.Enabled,
		CreatedAt: agent.CreatedAt.UTC(),
		TotalRows: agent.TotalRows,
	}

	if agent.Version.Valid {
		result.Version = &agent.Version.String
	}

	if agent.LastSeen.Valid {
		lastSeen := agent.LastSeen.Time.UTC()
		result.LastSeen = &lastSeen
	}

	if agent.Mode.Valid {
		result.Mode = &agent.Mode.String
	}

	return result
}
