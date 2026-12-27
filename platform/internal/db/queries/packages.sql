-- name: SavePackage :one
insert into packages (
    id,
    name,
    version,
    type,
    language,
    purl
) values (
    @id,
    @name,
    @version,
    @type,
    coalesce(sqlc.narg(language), ''),
    coalesce(sqlc.narg(purl), '')
)
on conflict (name, version, type, language, purl)
do update set last_seen = current_timestamp
returning id;

-- name: ListPackages :many
select
    packages.*,
    count(*) over() as total_rows
from packages
where (
    name like '%' || @filter || '%'
    or version like '%' || @filter || '%'
    or type like '%' || @filter || '%'
    or language like '%' || @filter || '%'
    or purl like '%' || @filter || '%'
)
group by name, version, type, language, purl
order by name asc, version asc, type asc, language asc, purl asc
limit @limit offset @offset;

-- name: ListPackage :one
select *
from packages
where packages.id = @package_id;

-- name: SaveSBOMPackage :exec
insert into sbom_packages (
    sbom_id,
    package_id
) values (
    @sbom_id,
    @package_id
) on conflict (sbom_id, package_id) do nothing;

-- name: ListPackageSBOMs :many
select
    sboms.id,
    sqlc.embed(agents),
    sboms.scan_target,
    sboms.received_at,
    sboms.status,
    sboms.processed_at,
    scans.id as scan_id,
    count(*) over() as total_rows
from sbom_packages
join sboms on sboms.id = sbom_packages.sbom_id
join agents on agents.id = sboms.agent_id
left join scans on scans.sbom_id = sboms.id
where sbom_packages.package_id = @package_id
order by sboms.received_at desc, sboms.id desc
limit @limit offset @offset;

-- name: GetSBOMPackageID :one
select packages.id
from packages
join sbom_packages on sbom_packages.package_id = packages.id
where sbom_packages.sbom_id = @sbom_id
    and packages.name = @name
    and packages.version = @version
    and packages.type = @type
    and packages.language = sqlc.narg(language)
    and packages.purl = sqlc.narg(purl);
