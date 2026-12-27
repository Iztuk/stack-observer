platform_binary_name=stack_observer
platform_main_path=platform/

agent_binary_name=stack_observer_agent
agent_main_path=agent/

frontend_path=platform/frontend
frontend_dist_path=platform/internal/frontend/dist

build_dir=bin

container_runtime?=podman
platform_image=stackobserver-platform
agent_image=stackobserver-agent
image_tag?=dev

# Default target
.PHONY: all
all: build

# Build all application components
.PHONY: build
build: build-platform build-agent

# Build the React frontend
.PHONY: build-frontend
build-frontend:
	@echo "Building frontend..."
	cd $(frontend_path) && npm ci && npm run build

# Build the platform binary
.PHONY: build-platform
build-platform: build-frontend
	@echo "Building platform..."
	@mkdir -p $(build_dir)
	cd $(platform_main_path) && go build -o $(CURDIR)/$(build_dir)/$(platform_binary_name) .

# Build the agent binary
.PHONY: build-agent
build-agent:
	@echo "Building agent..."
	@mkdir -p $(build_dir)
	cd $(agent_main_path) && go build -o $(CURDIR)/$(build_dir)/$(agent_binary_name) .

# Build all container images
.PHONY: build-containers
build-containers: build-container-platform build-container-agent

# Build the platform container image
.PHONY: build-container-platform
build-container-platform:
	@echo "Building platform container..."
	$(container_runtime) build \
		-f $(platform_main_path)Containerfile \
		-t $(platform_image):$(image_tag) .

# Build the agent container image
.PHONY: build-container-agent
build-container-agent:
	@echo "Building agent container..."
	$(container_runtime) build \
		-f $(agent_main_path)Containerfile \
		-t $(agent_image):$(image_tag) .

# Clean build artifacts
.PHONY: clean
clean:
	@echo "Cleaning..."
	cd $(platform_main_path) && go clean
	cd $(agent_main_path) && go clean
	@rm -rf $(build_dir)
	@rm -rf $(frontend_dist_path)

# Remove container images
.PHONY: clean-containers
clean-containers:
	@echo "Cleaning container images..."
	$(container_runtime) rmi $(platform_image):$(image_tag) $(agent_image):$(image_tag)
