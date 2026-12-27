-- +goose Up
create table users (
    id text primary key not null,

    username text not null default '',
    first_name text not null default '',
    last_name text not null default '',

    oidc_issuer text not null,
    oidc_subject text not null,

    enabled boolean not null default true
        check (enabled in (0, 1)),

    created_at datetime not null default current_timestamp,
    last_login datetime,

    unique (oidc_issuer, oidc_subject)
);

-- +goose Down
drop table users;
