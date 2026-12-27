# StackObserver

StackObserver collects software bills of materials (SBOMs) from agents and presents software inventory and vulnerability findings in a web dashboard.

## Features

- Agent scans of configured directories and authenticated SBOM submission.
- Centralized SBOM storage and vulnerability analysis.
- Web dashboard for agents, scans, packages, SBOMs, and findings.
- OIDC authentication and optional TLS or mutual TLS for agent connections.

## Getting Started

Install Go, Node.js, npm, and Make, then build the platform and agent:

```sh
make build
```

Configure the platform and start it:

```sh
./bin/stack_observer --config path/to/platform.yaml start
```

Register an agent through the dashboard, configure it with its issued credentials, and start it in another terminal:

```sh
./bin/stack_observer_agent --config path/to/agent.yaml start
```

## Documentation

The project wiki is the home for configuration, deployment, architecture, and usage documentation.

## License

StackObserver is licensed under the [Apache License 2.0](LICENSE).
