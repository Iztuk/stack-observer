# Stack Observer Java and .NET fixtures
Extract into the agent directory. From agent, run:

    nix-shell -p jdk21 maven dotnet-sdk_10 gnumake
    make -C testdata -f Makefile.fixtures all

Scan dir:./testdata/applications with your existing agent. The Makefile is separately named to avoid overwriting your existing Makefile or Go fixture. Dependencies are pinned for testing, not necessarily fully patched. Both apps bind to loopback by default. Builds require access to Maven Central and NuGet. No database is required.

Expected packages: Java commons-lang3 3.17.0, gson 2.13.1, Spring Boot 3.5.0; .NET Newtonsoft.Json 13.0.3, Dapper 2.1.66, Npgsql 9.0.4. Actual discovery depends on Syft version and catalogers.
