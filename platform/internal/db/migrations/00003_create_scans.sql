-- +goose Up
create table scans (
    id text primary key not null,
    sbom_id text not null,

    package_count integer not null default 0
        check (package_count >= 0),
    vulnerability_count integer not null default 0
        check (vulnerability_count >= 0),
    ignored blob not null default X'5B5D',
    content blob not null,

    scanned_at datetime not null,

    foreign key (sbom_id)
        references sboms(id)
        on delete cascade
);

create index idx_scans_sbom_id on scans(sbom_id);

create index idx_scans_created_at on scans(scanned_at);

-- +goose Down
drop table scans;
