<!-- SPECKIT START -->

<!-- SPECKIT END -->

# Project structure

Projects:
- ZSLabs.Stride.Web - frontend
- ZSLabs.Stride.Api - REST API
- ZSLabs.Stride.App - includes services under "Services" subfolder
- ZSLabs.Stride.Domain - includes EF entities under "Entities" subfolder, enums under "Enums" subfolder, etc.
- ZSLabs.Stride.Persistence - includes DBContext, migrations, configurations, etc.

# General coding guidelines

All .NET project names and namespaces should have prefix "ZSLabs.Stride.".  
Regular source code should be added to /src/ folder. Unit tests should be added to /tests/ folder.  

EF entities should not contain any business logic, only data and constructors.  

For each added NuGet package and frontend dependency check the latest stable version and use it.

# Validation of changes and code cleanup

When change is complete, ensure that there is no unused code, using statements, NuGet packages, resources, or files.  
If C# or csproj files were added or updated as a part of the change, run all unit tests.  
For each frontend change, open a browser and validate the change.  
The browser is available to you via tools.  
If you don’t see the browser tools initially, use the tool_search tool to find them.  
If you want to start the REST API project, use HTTPS profile with url https://localhost:7080.  
Local database always contain 2 seeded users:  
1. Admin user with Username: "admin" and Password: "ChangeMe123!"
1. Regular user with Username: "a" and Password: "a"
 