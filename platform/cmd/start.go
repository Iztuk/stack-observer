/*
Copyright © 2026 John Andrew Kutz <johnandrew.kutz@gmail.com>
*/
package cmd

import (
	"fmt"
	"log"
	"net"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"stack-observer-platform/internal/server"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/spf13/cobra"
	"github.com/spf13/viper"
)

var backgroundChild bool

// startCmd represents the start command
var startCmd = &cobra.Command{
	Use:   "start",
	Short: "Start StackObserver's platform.",
	Args:  cobra.NoArgs,
	PreRunE: func(cmd *cobra.Command, args []string) error {
		return validateStartConfig()
	},
	RunE: func(cmd *cobra.Command, args []string) error {
		background := viper.GetBool("background")
		logPath := viper.GetString("appLog")

		if background && !backgroundChild {
			executable, err := os.Executable()
			if err != nil {
				return fmt.Errorf("failed to retrieve executable path: %w", err)
			}

			childArgs := append([]string{}, os.Args[1:]...)

			childArgs = append(childArgs, "--background-child=true")

			child := exec.Command(executable, childArgs...)

			child.Stdin = nil
			child.Stdout = os.Stdout
			child.Stderr = os.Stderr

			child.SysProcAttr = &syscall.SysProcAttr{
				Setsid: true,
			}

			if err := child.Start(); err != nil {
				return fmt.Errorf("failed to launch StackObserver in background: %w", err)
			}

			pid := child.Process.Pid

			if err := child.Process.Release(); err != nil {
				return fmt.Errorf("failed to release background process: %w", err)
			}

			fmt.Printf(
				"StackObserver background process launched with PID %d\n",
				pid,
			)

			return nil
		}

		// Everything below here runs in the actual server process.

		pidPath, err := getPIDPath()
		if err != nil {
			return err
		}

		if err := ensureNotRunning(pidPath); err != nil {
			return err
		}

		if err := writePID(pidPath); err != nil {
			return err
		}

		defer os.Remove(pidPath)

		ctx, stop := signal.NotifyContext(
			cmd.Context(),
			os.Interrupt,
			syscall.SIGTERM,
		)
		defer stop()

		return server.RunServer(ctx, background, logPath)
	},
}

func init() {
	rootCmd.AddCommand(startCmd)

	// Here you will define your flags and configuration settings.

	// Cobra supports Persistent Flags which will work for this command
	// and all subcommands, e.g.:
	// startCmd.PersistentFlags().String("foo", "", "A help for foo")

	// Cobra supports local flags which will only run when this command
	// is called directly, e.g.:
	// startCmd.Flags().BoolP("toggle", "t", false, "Help message for toggle")
	defaultLogPath, err := getDefaultAppLog()
	if err != nil {
		log.Fatalf("failed to retrieve user configuration directory: %v", err)
	}

	// HTTP and gRPC server configuration defaults.
	viper.SetDefault("httpServer.address", "localhost:8080")
	viper.SetDefault("gRPCServer.address", "localhost:8081")

	// Application configuration defaults.
	viper.SetDefault("background", false)
	viper.SetDefault("appLog", defaultLogPath)

	// Database configuration defaults.
	viper.SetDefault("database.address", "tmp/app.db")

	// Grype configuration defaults.
	viper.SetDefault("grype.database.directory", "tmp/grype")
	viper.SetDefault("grype.database.update.auto", true)
	viper.SetDefault("grype.database.update.interval", 6*time.Hour)

	// Scanner configuration defaults.
	viper.SetDefault("scanner.worker.pollInterval", 5*time.Second)

	// Authentication configuration details.
	viper.SetDefault("auth.enabled", true)
	viper.SetDefault("auth.jwt.expiration", 30*time.Minute)
	viper.SetDefault("auth.jwt.signingKey", "")

	viper.SetDefault("auth.local.enabled", true)

	viper.SetDefault("auth.local.argon2id.memory", 64*1024)
	viper.SetDefault("auth.local.argon2id.iterations", 3)
	viper.SetDefault("auth.local.argon2id.parallelism", 4)
	viper.SetDefault("auth.local.argon2id.saltLength", 16)
	viper.SetDefault("auth.local.argon2id.keyLength", 32)

	// TLS configuration defaults
	viper.SetDefault("httpServer.tls.enabled", false)
	viper.SetDefault("gRPCServer.tls.enabled", false)
	viper.SetDefault("gRPCServer.tls.mutual", false)

	viper.SetDefault("tls.cert", "")
	viper.SetDefault("tls.key", "")
	viper.SetDefault("tls.ca", "")

	// HTTP and gRPC server flags.
	startCmd.Flags().String(
		"http-addr",
		"localhost:8080",
		"Listening address for the HTTP server (host:port).",
	)

	startCmd.Flags().String(
		"grpc-addr",
		"localhost:8081",
		"Listening address for the gRPC ingest server (host:port).",
	)

	// Application flags.
	startCmd.Flags().BoolP(
		"background",
		"b",
		false,
		"Run StackObserver platform as a background process.",
	)

	startCmd.Flags().StringP(
		"app-log",
		"l",
		defaultLogPath,
		"Path to the platform application log file.",
	)

	startCmd.Flags().BoolVar(
		&backgroundChild,
		"background-child",
		false,
		"Indicates that the process is a background child.",
	)

	// Database flags.
	startCmd.Flags().String(
		"db-path",
		"tmp/app.db",
		"Path to the platform SQLite database file.",
	)

	// Grype flags.
	startCmd.Flags().String(
		"grype-db-dir",
		"tmp/grype",
		"Directory for storing the Grype vulnerability database.",
	)

	startCmd.Flags().Bool(
		"grype-auto-update",
		true,
		"Automatically update the Grype vulnerability database during initialization.",
	)

	// Scanner flags.
	startCmd.Flags().Duration(
		"poll-interval",
		5*time.Second,
		"Interval between checks for pending SBOMs.",
	)

	cobra.CheckErr(startCmd.Flags().MarkHidden("background-child"))

	// Bind HTTP and gRPC server configuration.
	cobra.CheckErr(viper.BindPFlag("httpServer.address", startCmd.Flags().Lookup("http-addr")))

	cobra.CheckErr(viper.BindPFlag("gRPCServer.address", startCmd.Flags().Lookup("grpc-addr")))

	// Bind application configuration.
	cobra.CheckErr(viper.BindPFlag("background", startCmd.Flags().Lookup("background")))

	cobra.CheckErr(viper.BindPFlag("appLog", startCmd.Flags().Lookup("app-log")))

	// Bind database configuration.
	cobra.CheckErr(viper.BindPFlag("database.address", startCmd.Flags().Lookup("db-path")))

	// Bind Grype configuration.
	cobra.CheckErr(viper.BindPFlag("grype.database.directory", startCmd.Flags().Lookup("grype-db-dir")))

	cobra.CheckErr(viper.BindPFlag("grype.database.autoUpdate", startCmd.Flags().Lookup("grype-auto-update")))

	// Bind scanner configuration.
	cobra.CheckErr(viper.BindPFlag("scanner.worker.pollInterval", startCmd.Flags().Lookup("poll-interval")))

	// Bind JWT signing key to environment variable.
	cobra.CheckErr(viper.BindEnv("auth.jwt.signingKey", "STACK_OBSERVER_JWT_SIGNING_KEY"))
}

// validateStartConfig validates the effective platform configuration
// before starting the server process.
func validateStartConfig() error {
	required := []struct {
		key  string
		flag string
	}{
		{"httpServer.address", "--http-addr"},
		{"gRPCServer.address", "--grpc-addr"},
		{"database.address", "--db-path"},
		{"grype.database.directory", "--grype-db-dir"},
		{"appLog", "--app-log"},
	}

	var missing []string

	for _, field := range required {
		if strings.TrimSpace(viper.GetString(field.key)) == "" {
			missing = append(
				missing,
				fmt.Sprintf("%s (%s)", field.key, field.flag),
			)
		}
	}

	if len(missing) > 0 {
		return fmt.Errorf(
			"missing required platform configuration: %s",
			strings.Join(missing, ", "),
		)
	}

	// Validate HTTP and gRPC listening addresses.
	addresses := []struct {
		name    string
		address string
	}{
		{"HTTP server", viper.GetString("httpServer.address")},
		{"gRPC server", viper.GetString("gRPCServer.address")},
	}

	for _, server := range addresses {
		_, port, err := net.SplitHostPort(server.address)
		if err != nil {
			return fmt.Errorf(
				"invalid %s address: expected host:port",
				server.name,
			)
		}

		portNumber, err := strconv.Atoi(port)
		if err != nil || portNumber < 1 || portNumber > 65535 {
			return fmt.Errorf(
				"invalid %s address: invalid port number",
				server.name,
			)
		}
	}

	// Prevent HTTP and gRPC from using the same listening address.
	if viper.GetString("httpServer.address") == viper.GetString("gRPCServer.address") {
		return fmt.Errorf(
			"HTTP and gRPC servers cannot use the same listening address",
		)
	}

	// Validate the vulnerability scanner polling interval.
	if viper.GetDuration("scanner.worker.pollInterval") <= 0 {
		return fmt.Errorf(
			"scanner polling interval must be a valid duration greater than zero",
		)
	}

	return nil
}

func getDefaultAppLog() (string, error) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}

	return filepath.Join(configDir, "stack-observer.log"), nil
}

func getPIDPath() (string, error) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}

	dir := filepath.Join(configDir, "stack-observer")

	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}

	return filepath.Join(dir, "stack-observer.pid"), nil
}

func ensureNotRunning(path string) error {
	data, err := os.ReadFile(path)

	if os.IsNotExist(err) {
		return nil
	}

	if err != nil {
		return fmt.Errorf("failed to read PID file: %w", err)
	}

	pid, err := strconv.Atoi(strings.TrimSpace(string(data)))
	if err != nil || pid <= 0 {
		// Bad/stale PID file — remove it.
		return os.Remove(path)
	}

	// Signal 0 doesn't kill the process.
	// It only checks whether the PID exists.
	err = syscall.Kill(pid, 0)

	if err == nil || err == syscall.EPERM {
		return fmt.Errorf(
			"StackObserver platform is already running with PID %d",
			pid,
		)
	}

	if err != syscall.ESRCH {
		return fmt.Errorf("failed to check platform process: %w", err)
	}

	// PID file exists, but the process does not.
	// Treat it as stale.
	return os.Remove(path)
}

func writePID(path string) error {
	pid := os.Getpid()

	if err := os.WriteFile(
		path,
		[]byte(strconv.Itoa(pid)),
		0o600,
	); err != nil {
		return fmt.Errorf("failed to write PID file: %w", err)
	}

	return nil
}
