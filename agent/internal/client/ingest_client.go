// Package client handles initialization of gRPC clients
package client

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"os"
	"stack-observer-proto/ingest"
	"time"

	"github.com/google/uuid"
	"github.com/spf13/viper"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/protobuf/types/known/timestamppb"
)

type IngestClient struct {
	AgentID    string
	AgentToken string
	Client     ingest.IngestServiceClient
	conn       *grpc.ClientConn
}

func NewIngestClient() (*IngestClient, error) {
	transportCreds, err := getTransportCredentials()
	if err != nil {
		return nil, fmt.Errorf("failed to configure transport credentials: %w", err)
	}

	conn, err := grpc.NewClient(
		viper.GetString("platform.address"),
		grpc.WithTransportCredentials(transportCreds),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to initialize gRPC client: %w", err)
	}

	client := ingest.NewIngestServiceClient(conn)

	return &IngestClient{
		AgentID:    viper.GetString("agent.id"),
		AgentToken: viper.GetString("agent.token"),
		Client:     client,
		conn:       conn,
	}, nil
}

func (c *IngestClient) Close() error {
	return c.conn.Close()
}

func (c *IngestClient) SendSBOM(scanTarget string, scannedAt time.Time, sbom []byte) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	_, err := c.Client.SendSBOM(ctx, &ingest.SBOMRequest{
		AgentId:    c.AgentID,
		AgentToken: c.AgentToken,
		SbomId:     uuid.NewString(),
		ScanTarget: scanTarget,
		ScannedAt:  timestamppb.New(scannedAt),
		Sbom:       sbom,
	})
	if err != nil {
		return fmt.Errorf("failed to send SBOM: %w", err)
	}

	return nil
}

func (c *IngestClient) SendHeartbeat() error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := c.Client.SendHeartbeat(ctx, &ingest.HeartbeatRequest{
		AgentId: c.AgentID,
		Mode:    viper.GetString("agent.mode"),
		Version: "v0.0.0",
		Token:   c.AgentToken,
	})
	if err != nil {
		return fmt.Errorf("failed to send heartbeat: %w", err)
	}

	return nil
}

func getTransportCredentials() (credentials.TransportCredentials, error) {
	tlsEnabled := viper.GetBool("platform.tls.enabled")
	mutualTLS := viper.GetBool("platform.tls.mutual")

	if mutualTLS && !tlsEnabled {
		return nil, fmt.Errorf("mutual TLS requires TLS to be enabled")
	}

	if !tlsEnabled {
		return insecure.NewCredentials(), nil
	}

	tlsConfig := &tls.Config{
		MinVersion: tls.VersionTLS12,
	}

	caPath := viper.GetString("platform.tls.ca")

	if caPath != "" {
		caCert, err := os.ReadFile(caPath)
		if err != nil {
			return nil, fmt.Errorf("failed to read CA certificate: %w", err)
		}

		caCertPool := x509.NewCertPool()

		if !caCertPool.AppendCertsFromPEM(caCert) {
			return nil, fmt.Errorf("failed to parse CA certificate")
		}

		tlsConfig.RootCAs = caCertPool
	}

	if mutualTLS {
		agentCert, err := tls.LoadX509KeyPair(
			viper.GetString("platform.tls.cert"),
			viper.GetString("platform.tls.key"),
		)
		if err != nil {
			return nil, fmt.Errorf("failed to load agent certificate: %w", err)
		}

		tlsConfig.Certificates = []tls.Certificate{agentCert}
	}

	return credentials.NewTLS(tlsConfig), nil
}
