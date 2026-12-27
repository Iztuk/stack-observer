-- name: UpsertUser :one
insert into users (
    id,
    username,
    first_name,
    last_name,
    oidc_issuer,
    oidc_subject,
    enabled,
    last_login
) values (
    @user_id,
    @username,
    @first_name,
    @last_name,
    @oidc_issuer,
    @oidc_subject,
    true,
    current_timestamp
) on conflict (oidc_issuer, oidc_subject)
do update set
    username = excluded.username,
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    last_login = current_timestamp
where users.enabled = true
returning *;

-- name: AuthenticateUser :one
select id
from users
where
    oidc_issuer = @oidc_issuer
    and oidc_subject = @oidc_subject
    and enabled = true;

-- name: GetUserByID :one
select *
from users
where id = @id;
