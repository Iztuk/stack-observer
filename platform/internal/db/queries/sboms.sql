-- name: SaveSBOM :exec
insert into sboms (id, agent_id, scan_target, content, content_hash)
values(@id, @agent_id, @scan_target, @content, @content_hash);

-- name: ListSBOMs :many
select
    sboms.*,
    agents.name as agent_name,
    count(*) over() as total_rows
from sboms
inner join agents on agents.id = sboms.agent_id
where (
    sboms.id like '%' || @filter || '%'
    or sboms.agent_id like '%' || @filter || '%'
    or agents.name like '%' || @filter || '%'
    or sboms.scan_target like '%' || @filter || '%'
    or sboms.content_hash like '%' || @filter || '%'
    or sboms.status like '%' || @filter || '%'
    or cast(sboms.received_at as text) like '%' || @filter || '%'
    or cast(sboms.processed_at as text) like '%' || @filter || '%'
)
order by sboms.received_at desc, sboms.id desc
limit @limit offset @offset;

-- name: ListSBOM :one
select
    sboms.*,
    scans.id as scan_id
from sboms
left join scans on scans.sbom_id = sboms.id
where sboms.id = @sbom_id
order by scans.scanned_at desc, scans.id desc
limit 1;

-- name: NextPendingSBOM :one
select id, content
from sboms
where status = 'pending'
order by received_at asc, id asc
limit 1;

-- name: CompleteSBOM :execrows
update sboms
set status = 'completed',
    processed_at = current_timestamp
where id = @sbom_id
and status = 'pending';

-- name: FailSBOM :execrows
update sboms
set status = 'failed',
    processed_at = current_timestamp
where id = @sbom_id;

-- name: ScanningQueueSummary :many
select status, count(*) as instance_count
from sboms
where julianday(received_at) >= julianday(cast(@time_frame as text))
group by status
order by instance_count desc;

-- name: GetSBOMScanTarget :one
select agent_id, scan_target
from sboms
where id = @sbom_id;

-- name: GetLatestScannedSBOMID :one
select id
from sboms
where agent_id = @agent_id
    and scan_target = @scan_target
    and (
        status = 'completed'
        or id = @sbom_id
    )
order by received_at desc, id desc
limit 1;
