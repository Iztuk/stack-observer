-- +goose NO TRANSACTION

-- +goose Up
pragma journal_mode = WAL;

-- +goose Down
pragma journal_mode = DELETE;
