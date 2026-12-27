package scanner

import (
	"fmt"
	"os"

	"github.com/anchore/clio"
	"github.com/anchore/grype/grype"
	"github.com/anchore/grype/grype/db/v6/distribution"
	"github.com/anchore/grype/grype/db/v6/installation"
	"github.com/anchore/grype/grype/vulnerability"
)

func InitVulnerabilityDB(dbDir string, autoUpdate bool) (vulnerability.Provider, *vulnerability.ProviderStatus, error) {
	if err := os.MkdirAll(dbDir, 0o750); err != nil {
		return nil, nil, fmt.Errorf("failed to create vulnerability database directory: %w", err)
	}

	distConfig := distribution.DefaultConfig()

	installConfig := installation.DefaultConfig(clio.Identification{
		Name: "stack-observer-platform",
	})

	installConfig.DBRootDir = dbDir

	provider, status, err := grype.LoadVulnerabilityDB(distConfig, installConfig, autoUpdate)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to load vulnerability database: %w", err)
	}

	if provider == nil {
		return nil, nil, fmt.Errorf("Grype returned an empty vulnerability provider.")
	}

	return provider, status, nil
}
