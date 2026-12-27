-- +goose Up
create table sboms (
    id text primary key not null,
    agent_id text not null references agents(id)
        on delete restrict,

    scan_target text not null,
    content blob not null,
    content_hash text not null,

    received_at datetime not null default current_timestamp,

    status text not null default 'pending'
        check (status in (
            'pending',
            'completed',
            'failed'
        )),

    processed_at datetime
);

create index idx_sboms_agent_id on sboms(agent_id);

create index idx_sboms_content_hash on sboms(content_hash);

create index idx_sboms_received_at on sboms(received_at);

create index idx_sboms_status on sboms(status);

-- +goose Down
drop table sboms;
