using Dapper;
using Newtonsoft.Json;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/", () => Results.Content(JsonConvert.SerializeObject(new
{
    application = "dotnet-server",
    version = "1.0.0",
    requestId = Guid.NewGuid(),
    message = "Hello from .NET"
}), "application/json"));

app.MapGet("/dependencies", () => Results.Ok(new
{
    newtonsoft = typeof(JsonConvert).Assembly.GetName().Version?.ToString(),
    dapper = typeof(SqlMapper).Assembly.GetName().Version?.ToString(),
    npgsql = typeof(NpgsqlConnection).Assembly.GetName().Version?.ToString()
}));

app.MapGet("/health", () => Results.Ok(new { status = "healthy" }));
app.Run("http://127.0.0.1:8083");
