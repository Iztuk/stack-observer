/*
Copyright © 2026 John Andrew Kutz <johnandrew.kutz@gmail.com>
*/
package cmd

import (
	"encoding/base64"
	"fmt"
	"log"
	"net"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"stack-observer-agent/internal/server"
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
	Short: "Start StackObserver's agent.",
	Args:  cobra.NoArgs,
	PreRunE: func(cmd *cobra.Command, args []string) error {
		return validateStartConfig()
	},
	RunE: func(cmd *cobra.Command, args []string) error {
		heartbeatInterval := viper.GetDuration("agent.heartbeatInterval")
		mode := strings.ToLower(viper.GetString("agent.mode"))
		background := viper.GetBool("background")
		logPath := viper.GetString("appLog")

		if mode == "persistent" {
			if background && !backgroundChild {
				executable, err := os.Executable()
				if err != nil {
					return fmt.Errorf("failed to retrieve executable path: %w", err)
				}

				childArgs := append([]string{}, os.Args[1:]...)

				childArgs = append(childArgs, "--background-child=true")

				if err = os.MkdirAll(filepath.Dir(logPath), 0o755); err != nil {
					return fmt.Errorf("failed to create log directory: %w", err)
				}

				logFile, err := os.OpenFile(
					logPath,
					os.O_CREATE|os.O_WRONLY|os.O_APPEND,
					0o600,
				)
				if err != nil {
					return fmt.Errorf("failed to open agent log file: %w", err)
				}
				defer logFile.Close()

				child := exec.Command(executable, childArgs...)

				child.Stdin = nil
				child.Stdout = logFile
				child.Stderr = logFile

				child.SysProcAttr = &syscall.SysProcAttr{
					Setsid: true,
				}

				if err := child.Start(); err != nil {
					return fmt.Errorf("failed to launch StackObserver agent in background: %w", err)
				}

				pid := child.Process.Pid

				if err := child.Process.Release(); err != nil {
					return fmt.Errorf("failed to release background process: %w", err)
				}

				fmt.Printf(
					"StackObserver agent background process launched with PID %d\n",
					pid,
				)

				return nil
			}

			// Everything below here runs in the actual agent process.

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
		}

		ctx, stop := signal.NotifyContext(
			cmd.Context(),
			os.Interrupt,
			syscall.SIGTERM,
		)
		defer stop()

		return server.StartServer(
			ctx,
			heartbeatInterval,
			mode,
			logPath,
			background,
		)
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

	// Agent configuration defaults.
	viper.SetDefault("agent.id", "")
	viper.SetDefault("agent.token", "")
	viper.SetDefault("agent.mode", "oneshot")
	viper.SetDefault("agent.heartbeatInterval", 60*time.Second)

	// Scanner configuration defaults.
	viper.SetDefault("scanner.init", false)
	viper.SetDefault("scanner.directories", []string{"."})
	viper.SetDefault("scanner.exclude", []string{})
	viper.SetDefault("scanner.workers.count", 1)
	viper.SetDefault("scanner.workers.sleep", 5*time.Second)
	viper.SetDefault("scanner.scan.interval", 6*time.Hour)
	viper.SetDefault("scanner.scan.timeout", 30*time.Minute)

	// Platform configuration defaults.
	viper.SetDefault("platform.address", "")

	// Platform TLS configuration defaults.
	viper.SetDefault("platform.tls.enabled", false)
	viper.SetDefault("platform.tls.mutual", false)

	viper.SetDefault("platform.tls.ca", "")
	viper.SetDefault("platform.tls.cert", "")
	viper.SetDefault("platform.tls.key", "")

	// Application configuration defaults.
	viper.SetDefault("background", false)
	viper.SetDefault("appLog", defaultLogPath)

	// Agent flags.
	startCmd.Flags().String(
		"agent-id",
		"",
		"Unique identifier assigned to the registered agent.",
	)

	startCmd.Flags().String(
		"agent-token",
		"",
		"Authentication token assigned to the registered agent.",
	)

	startCmd.Flags().String(
		"mode",
		"oneshot",
		"Agent execution mode (persistent or oneshot).",
	)

	startCmd.Flags().Duration(
		"heartbeat-interval",
		60*time.Second,
		"Interval between agent heartbeats.",
	)

	// Scanner flags.
	startCmd.Flags().BoolP(
		"scan",
		"s",
		false,
		"Initiate a scan on startup in persistent mode.",
	)

	startCmd.Flags().StringSliceP(
		"scan-dir",
		"d",
		[]string{"."},
		"Directories to scan for software packages and dependencies.",
	)

	startCmd.Flags().StringSlice(
		"exclude",
		[]string{},
		"Filesystem path patterns to exclude from scans.",
	)

	startCmd.Flags().Int(
		"scan-workers",
		1,
		"Number of concurrent scanner workers.",
	)

	startCmd.Flags().Duration(
		"worker-sleep",
		5*time.Second,
		"Interval between scanner queue checks when idle.",
	)

	startCmd.Flags().Duration(
		"scan-interval",
		6*time.Hour,
		"Interval between scheduled scans in persistent mode.",
	)

	startCmd.Flags().Duration(
		"scan-timeout",
		30*time.Minute,
		"Maximum duration of a scan.",
	)

	// Platform flags.
	startCmd.Flags().StringP(
		"platform-addr",
		"a",
		"",
		"gRPC address for the StackObserver platform (host:port).",
	)

	// Application flags.
	startCmd.Flags().BoolP(
		"background",
		"b",
		false,
		"Run StackObserver agent as a background process in persistent mode.",
	)

	startCmd.Flags().StringP(
		"app-log",
		"l",
		defaultLogPath,
		"Path to the agent application log file.",
	)

	startCmd.Flags().BoolVar(
		&backgroundChild,
		"background-child",
		false,
		"Indicates that the process is a background child.",
	)

	cobra.CheckErr(startCmd.Flags().MarkHidden("background-child"))

	// Bind agent configuration.
	cobra.CheckErr(viper.BindPFlag("agent.id", startCmd.Flags().Lookup("agent-id")))

	cobra.CheckErr(viper.BindPFlag("agent.token", startCmd.Flags().Lookup("agent-token")))

	cobra.CheckErr(viper.BindPFlag("agent.mode", startCmd.Flags().Lookup("mode")))

	cobra.CheckErr(viper.BindPFlag("agent.heartbeatInterval", startCmd.Flags().Lookup("heartbeat-interval")))

	// Bind scanner configuration.
	cobra.CheckErr(viper.BindPFlag("scanner.init", startCmd.Flags().Lookup("scan")))

	cobra.CheckErr(viper.BindPFlag("scanner.directories", startCmd.Flags().Lookup("scan-dir")))

	cobra.CheckErr(viper.BindPFlag("scanner.exclude", startCmd.Flags().Lookup("exclude")))

	cobra.CheckErr(viper.BindPFlag("scanner.workers.count", startCmd.Flags().Lookup("scan-workers")))

	cobra.CheckErr(viper.BindPFlag("scanner.workers.sleep", startCmd.Flags().Lookup("worker-sleep")))

	cobra.CheckErr(viper.BindPFlag("scanner.scan.interval", startCmd.Flags().Lookup("scan-interval")))

	cobra.CheckErr(viper.BindPFlag("scanner.scan.timeout", startCmd.Flags().Lookup("scan-timeout")))

	// Bind platform configuration.
	cobra.CheckErr(viper.BindPFlag("platform.address", startCmd.Flags().Lookup("platform-addr")))

	// Bind application configuration.
	cobra.CheckErr(viper.BindPFlag("background", startCmd.Flags().Lookup("background")))

	cobra.CheckErr(viper.BindPFlag("appLog", startCmd.Flags().Lookup("app-log")))

	// Bind agent credentials and platform address to environment variables.
	cobra.CheckErr(viper.BindEnv("agent.id", "STACK_OBSERVER_AGENT_ID"))

	cobra.CheckErr(viper.BindEnv("agent.token", "STACK_OBSERVER_AGENT_TOKEN"))

	cobra.CheckErr(viper.BindEnv("platform.address", "STACK_OBSERVER_PLATFORM_ADDR"))
}

// validateStartConfig validates the effective agent configuration
// before starting the agent process.
func validateStartConfig() error {
	required := []struct {
		key  string
		flag string
	}{
		{"agent.id", "--agent-id"},
		{"agent.token", "--agent-token"},
		{"platform.address", "--platform-addr"},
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
			"missing required agent configuration: %s",
			strings.Join(missing, ", "),
		)
	}

	// Validate the agent authentication token.
	token := viper.GetString("agent.token")

	decodedToken, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil || len(decodedToken) != 32 {
		return fmt.Errorf(
			"invalid agent token: expected a URL-safe base64 encoded 32-byte token",
		)
	}

	// Validate the platform address.
	platformAddr := viper.GetString("platform.address")

	host, port, err := net.SplitHostPort(platformAddr)
	if err != nil || host == "" {
		return fmt.Errorf("invalid platform address: expected host:port")
	}

	portNumber, err := strconv.Atoi(port)
	if err != nil || portNumber < 1 || portNumber > 65535 {
		return fmt.Errorf("invalid platform address: invalid port number")
	}

	// Validate the agent execution mode.
	mode := strings.ToLower(viper.GetString("agent.mode"))

	if mode != "persistent" && mode != "oneshot" {
		return fmt.Errorf("invalid agent mode: expected persistent or oneshot")
	}

	if mode == "oneshot" && viper.GetBool("background") {
		return fmt.Errorf("background execution requires persistent mode")
	}

	// Validate the scanner directories.
	dirs := viper.GetStringSlice("scanner.directories")

	if len(dirs) == 0 {
		return fmt.Errorf("at least one scanner directory must be configured")
	}

	for _, dir := range dirs {
		if strings.TrimSpace(dir) == "" {
			return fmt.Errorf("scanner directories cannot contain empty paths")
		}
	}

	// Validate scanner worker configuration.
	if viper.GetInt("scanner.workers.count") <= 0 {
		return fmt.Errorf("scanner worker count must be greater than zero")
	}

	// Validate configured durations.
	durations := []struct {
		key  string
		name string
	}{
		{"agent.heartbeatInterval", "heartbeat interval"},
		{"scanner.workers.sleep", "scanner worker sleep interval"},
		{"scanner.scan.interval", "scan interval"},
		{"scanner.scan.timeout", "scan timeout"},
	}

	for _, duration := range durations {
		if viper.GetDuration(duration.key) <= 0 {
			return fmt.Errorf(
				"%s must be a valid duration greater than zero",
				duration.name,
			)
		}
	}

	// Validate application logging configuration.
	if strings.TrimSpace(viper.GetString("appLog")) == "" {
		return fmt.Errorf("application log path cannot be empty")
	}

	return nil
}

func getDefaultAppLog() (string, error) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}

	return filepath.Join(
		configDir,
		"stack-observer-agent",
		"agent.log",
	), nil
}

func getPIDPath() (string, error) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}

	dir := filepath.Join(configDir, "stack-observer-agent")

	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}

	return filepath.Join(dir, "agent.pid"), nil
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
		return fmt.Errorf("StackObserver agent is already running with PID %d", pid)
	}

	if err != syscall.ESRCH {
		return fmt.Errorf("failed to check agent process: %w", err)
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
