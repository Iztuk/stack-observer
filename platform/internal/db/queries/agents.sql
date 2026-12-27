-- name: RegisterAgent :one
insert into agents (id, name, token_hash, enabled)
values(@id, @name, @token_hash, @enabled)
on conflict (name) do nothing
returning id;

-- name: ListAgents :many
select
    agents.id,
    agents.name,
    agents.mode,
    agents.version,
    agents.enabled,
    agents.created_at,
    agents.last_seen,
    count(*) over() as total_rows
from agents
where (
    id like '%' || @filter || '%'
    or name like '%' || @filter || '%'
    or mode like '%' || @filter || '%'
    or version like '%' || @filter || '%'
    or (
        case
            when enabled = true then 'enabled'
            else 'disabled'
        end
    ) like '%' || @filter || '%'
    or cast(created_at as text) like '%' || @filter || '%'
    or cast(last_seen as text) like '%' || @filter || '%'
)
order by last_seen desc, id desc
limit @limit offset @offset;

-- name: ListAgent :one
select id, name, mode, version, enabled, created_at, last_seen
from agents
where id = @id;

-- name: UpdateAgentRecord :one
update agents
set
    name = @name,
    enabled = @enabled
where agents.id = @id
    and not exists (
        select 1
        from agents as existing
        where existing.name = @name
            and existing.id != @id
    )
returning name, mode, version, enabled, created_at, last_seen;

-- name: UpdateAgentMetadata :execrows
update agents
set 
    mode = @mode,
    version = @version,
    last_seen = current_timestamp
where id = @id
    and token_hash = @token_hash
    and enabled = true;

-- name: DeleteAgent :execrows
delete from agents
where agents.id = @id
    and not exists (
        select 1
        from sboms
        where sboms.agent_id = agents.id
    );

-- name: UpdateAgentToken :execrows
update agents
set token_hash = @token_hash
where id = @id;

-- name: AuthenticateAgent :one
select id
from agents
where id = @id
    and token_hash = @token_hash
    and enabled = true;

