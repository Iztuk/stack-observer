// Package packages handles the API calls in relation to sbom packages.
package packages

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"stack-observer-platform/internal/models"
	"stack-observer-platform/internal/repository"
	"strconv"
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
	mux.HandleFunc("GET /api/packages", h.ListPackages)
	mux.HandleFunc("GET /api/packages/{packageId}", h.ListPackage)
	mux.HandleFunc("GET /api/packages/{packageId}/sboms", h.ListPackageSBOMs)

	mux.HandleFunc("GET /api/packages/{packageId}/vulnerability-findings", h.ListPackageVulnFindings)
}

func (h *Handler) ListPackages(w http.ResponseWriter, r *http.Request) {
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

	packages, err := h.queries.ListPackages(r.Context(), repository.ListPackagesParams{
		Limit:  limit,
		Offset: limit * (page - 1),
		Filter: sql.NullString{
			String: filter,
			Valid:  true,
		},
	})
	if err != nil {
		http.Error(w, "failed to retrieve packages", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(packages)
	if err != nil {
		http.Error(w, "failed to retrieve packages", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) ListPackage(w http.ResponseWriter, r *http.Request) {
	packageID := r.PathValue("packageId")

	pkg, err := h.queries.ListPackage(r.Context(), packageID)
	if err != nil {
		http.Error(w, "failed to retrieve package", http.StatusInternalServerError)
		return
	}

	jsonData, err := json.Marshal(pkg)
	if err != nil {
		http.Error(w, "failed to retrieve package", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) ListPackageSBOMs(w http.ResponseWriter, r *http.Request) {
	packageID := r.PathValue("packageId")

	var page, limit int64 = 1, 10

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

	packageSbomsRaw, err := h.queries.ListPackageSBOMs(r.Context(), repository.ListPackageSBOMsParams{
		PackageID: packageID,
		Limit:     limit,
		Offset:    limit * (page - 1),
	})
	if err != nil {
		http.Error(w, "failed to retrieve package SBOMs", http.StatusInternalServerError)
		return
	}

	var pkgSboms []models.PackageSBOMsRow
	for _, pkgSbom := range packageSbomsRaw {
		pkgSboms = append(pkgSboms, models.NewPackageSBOMsRow(pkgSbom))
	}

	jsonData, err := json.Marshal(pkgSboms)
	if err != nil {
		http.Error(w, "failed to retrieve package SBOMs", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}

func (h *Handler) ListPackageVulnFindings(w http.ResponseWriter, r *http.Request) {
	packageID := r.PathValue("packageId")

	var page, limit int64 = 1, 10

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

	filter := r.URL.Query().Get("filter")

	vulnsRaw, err := h.queries.ListVulnsByPackage(r.Context(), repository.ListVulnsByPackageParams{
		PackageID: packageID,
		Filter: sql.NullString{
			String: filter,
			Valid:  true,
		},
		Limit:  limit,
		Offset: limit * (page - 1),
	})
	if err != nil {
		http.Error(w, "failed to retrieve package vulnerabilities", http.StatusInternalServerError)
		return
	}

	var vulns []models.VulnerabilityFindingListRow
	for _, vuln := range vulnsRaw {
		row, err := models.NewVulnerabilityFindingListRow(vuln)
		if err != nil {
			http.Error(w, "failed to decode package vulnerabilities", http.StatusInternalServerError)
			return
		}
		vulns = append(vulns, row)
	}

	jsonData, err := json.Marshal(vulns)
	if err != nil {
		http.Error(w, "failed to retrieve package vulnerabilities", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	w.Write(jsonData)
}
