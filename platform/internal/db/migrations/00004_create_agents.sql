-- +goose Up
create table agents (
    id text primary key not null,

    name text unique not null,
    "mode" text
        check ("mode" in (
            'persistent',
            'oneshot'
        )),
    version text,
    token_hash text not null,
    enabled boolean not null default true
        check (enabled in (0, 1)),
    
    created_at datetime not null default current_timestamp,
    last_seen datetime
);

-- +goose Down
drop table agents;
