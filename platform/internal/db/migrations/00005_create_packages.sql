-- +goose Up
create table packages (
    id text primary key not null,

    name text not null,
    version text not null,
    type text not null,
    language text not null default '',
    purl text not null default '',

    first_seen datetime not null default current_timestamp,
    last_seen datetime not null default current_timestamp,

    unique (name, version, type, language, purl)
);

create index idx_package_name on packages(name);

create table sbom_packages (
    sbom_id text not null references sboms(id)
        on delete cascade,
    package_id text not null references packages(id)
        on delete restrict,

    primary key (sbom_id, package_id)
);

create index idx_sbom_packages_package_id on sbom_packages(package_id);

-- +goose Down
drop table sbom_packages;
drop table packages;
