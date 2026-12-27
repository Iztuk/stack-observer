-- name: SaveScan :exec
insert into scans (id, sbom_id, package_count, vulnerability_count, ignored, content, scanned_at)
values (@id, @sbom_id, @package_count, @vulnerability_count, @ignored, @content, @scanned_at)
returning @id;

-- name: ListScans :many
select scans.*,
    count(*) over() as total_rows
from scans
where (
    id like '%' || @filter || '%'
    or sbom_id like '%' || @filter || '%'
    or cast(scanned_at as text) like '%' || @filter || '%'
)
order by scanned_at desc
limit @limit offset @offset;

-- name: ListScan :one
select *
from scans
where id = @scan_id;

-- name: VulnerabilitySummaryDateRange :many
select vulnerability_count,
    content,
    scanned_at
from scans
where julianday(scanned_at) >= julianday(cast(@time_frame as text))
order by scanned_at desc;
