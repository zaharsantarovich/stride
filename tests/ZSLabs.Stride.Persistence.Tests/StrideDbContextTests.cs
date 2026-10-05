using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using ZSLabs.Stride.Domain.Enums;
using TaskStatus = ZSLabs.Stride.Domain.Enums.TaskStatus;
using SubtaskStatus = ZSLabs.Stride.Domain.Enums.SubtaskStatus;
using UserRole = ZSLabs.Stride.Domain.Enums.UserRole;
using ZSLabs.Stride.Domain.Entities;
using ZSLabs.Stride.Persistence;

namespace ZSLabs.Stride.Persistence.Tests;

public class StrideDbContextTests
{
    [Fact]
    public void TaskItemMapping_UsesSnakeCaseTasksTable()
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        using var context = CreateContext(connection);

        var tableName = context.Model.FindEntityType(typeof(TaskItem))?.GetTableName();

        Assert.Equal("tasks", tableName);
    }

    [Theory]
    [InlineData(typeof(User), "users", nameof(User.CreatedAt), "created_at")]
    [InlineData(typeof(User), "users", nameof(User.PasswordHash), "password_hash")]
    [InlineData(typeof(Space), "spaces", nameof(Space.AuthorId), "author_id")]
    [InlineData(typeof(TaskItem), "tasks", nameof(TaskItem.SpaceId), "space_id")]
    [InlineData(typeof(Subtask), "subtasks", nameof(Subtask.TaskId), "task_id")]
    [InlineData(typeof(Comment), "comments", nameof(Comment.SubtaskId), "subtask_id")]
    public void SnakeCaseNaming_EntityProperties_MapsToSnakeCaseColumns(
        Type entityType, string tableName, string propertyName, string columnName)
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        using var context = CreateContext(connection);

        var entity = context.Model.FindEntityType(entityType);
        Assert.NotNull(entity);
        Assert.Equal(tableName, entity.GetTableName());

        var property = entity.FindProperty(propertyName);
        Assert.NotNull(property);
        var table = StoreObjectIdentifier.Table(tableName, entity.GetSchema());
        Assert.Equal(columnName, property.GetColumnName(table));
    }

    [Fact]
    public async Task CommentCheckConstraint_BothOrNeitherOwner_RejectsInsert()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync(cancellationToken);
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync(cancellationToken);

        var commentEntity = context.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(Comment));
        Assert.NotNull(commentEntity);
        Assert.Equal("ck_comments_exactly_one_owner", Assert.Single(commentEntity.GetCheckConstraints()).Name);

        var user = new User("comment-owner", "hash", null, UserRole.Regular, DateTime.UtcNow);
        context.Users.Add(user);
        await context.SaveChangesAsync(cancellationToken);

        var space = new Space("comments", "Comments", user.Id, false, DateTime.UtcNow);
        context.Spaces.Add(space);
        await context.SaveChangesAsync(cancellationToken);

        var task = new TaskItem(space.Id, "Task", null, TaskStatus.Backlog, TaskPriority.Medium, user.Id, null, null, DateTime.UtcNow);
        context.Tasks.Add(task);
        await context.SaveChangesAsync(cancellationToken);

        var subtask = new Subtask(task.Id, "Subtask", null, SubtaskStatus.Todo, user.Id, null, null, DateTime.UtcNow);
        context.Subtasks.Add(subtask);
        await context.SaveChangesAsync(cancellationToken);

        context.Comments.Add(new Comment(task.Id, subtask.Id, user.Id, "Both owners", DateTime.UtcNow));
        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync(cancellationToken));

        context.ChangeTracker.Clear();
        context.Comments.Add(new Comment(null, null, user.Id, "Neither owner", DateTime.UtcNow));
        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync(cancellationToken));
    }

    [Fact]
    public async Task SpaceDelete_RelatedTasksSubtasksAndComments_CascadesDelete()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync(cancellationToken);
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync(cancellationToken);

        var user = new User("owner", "hash", "owner@example.com", UserRole.Regular, DateTime.UtcNow);
        context.Users.Add(user);
        await context.SaveChangesAsync(cancellationToken);

        var space = new Space("home", "Home", user.Id, true, DateTime.UtcNow);
        context.Spaces.Add(space);
        await context.SaveChangesAsync(cancellationToken);

        var task = new TaskItem(space.Id, "Task", null, TaskStatus.Backlog, TaskPriority.Medium, user.Id, null, null, DateTime.UtcNow);
        context.Tasks.Add(task);
        await context.SaveChangesAsync(cancellationToken);

        var subtask = new Subtask(task.Id, "Subtask", null, SubtaskStatus.Todo, user.Id, null, null, DateTime.UtcNow);
        context.Subtasks.Add(subtask);
        await context.SaveChangesAsync(cancellationToken);

        context.Comments.AddRange(
            new Comment(task.Id, null, user.Id, "Task comment", DateTime.UtcNow),
            new Comment(null, subtask.Id, user.Id, "Subtask comment", DateTime.UtcNow));
        await context.SaveChangesAsync(cancellationToken);

        context.Spaces.Remove(space);
        await context.SaveChangesAsync(cancellationToken);

        Assert.Equal(0, await context.Spaces.CountAsync(cancellationToken));
        Assert.Equal(0, await context.Tasks.CountAsync(cancellationToken));
        Assert.Equal(0, await context.Subtasks.CountAsync(cancellationToken));
        Assert.Equal(0, await context.Comments.CountAsync(cancellationToken));
    }

    [Fact]
    public async Task DatabaseConstraints_UsernameAndSpaceKey_EnforcesUniqueness()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync(cancellationToken);
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync(cancellationToken);

        var user = new User("duplicate", "hash", null, UserRole.Regular, DateTime.UtcNow);
        context.Users.Add(user);
        await context.SaveChangesAsync(cancellationToken);

        context.Users.Add(new User("duplicate", "hash2", null, UserRole.Regular, DateTime.UtcNow));
        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync(cancellationToken));

        context.ChangeTracker.Clear();

        var persistedUser = await context.Users.SingleAsync(cancellationToken);
        var firstSpace = new Space("alpha", "Alpha", persistedUser.Id, false, DateTime.UtcNow);
        context.Spaces.Add(firstSpace);
        await context.SaveChangesAsync(cancellationToken);

        context.Spaces.Add(new Space("alpha", "Other", persistedUser.Id, true, DateTime.UtcNow));
        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync(cancellationToken));
    }

    [Fact]
    public async Task DateTimeMaterialization_StoredDateTimes_TagsAsUtc()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync(cancellationToken);
        var createdAt = DateTime.UtcNow;

        await using (var writeContext = CreateContext(connection))
        {
            await writeContext.Database.EnsureCreatedAsync(cancellationToken);
            writeContext.Users.Add(new User("utc-user", "hash", null, UserRole.Regular, createdAt));
            await writeContext.SaveChangesAsync(cancellationToken);
        }

        await using var readContext = CreateContext(connection);
        var user = await readContext.Users.SingleAsync(cancellationToken);

        Assert.Equal(DateTimeKind.Utc, user.CreatedAt.Kind);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task DateTimeConversion_UnspecifiedAndLocalKinds_PersistsAsUtc(bool hasDueDate)
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync(cancellationToken);
        var createdAt = new DateTime(2026, 10, 2, 12, 30, 0, DateTimeKind.Unspecified);
        DateTime? dueDate = hasDueDate ? new DateTime(2026, 10, 5, 18, 0, 0, DateTimeKind.Local) : null;

        await using (var writeContext = CreateContext(connection))
        {
            await writeContext.Database.EnsureCreatedAsync(cancellationToken);
            var user = new User("utc-owner", "hash", null, UserRole.Regular, DateTime.UtcNow);
            writeContext.Users.Add(user);
            await writeContext.SaveChangesAsync(cancellationToken);

            var space = new Space("utc", "UTC", user.Id, false, DateTime.UtcNow);
            writeContext.Spaces.Add(space);
            await writeContext.SaveChangesAsync(cancellationToken);

            var createdAtProperty = writeContext.Model.FindEntityType(typeof(TaskItem))!.FindProperty(nameof(TaskItem.CreatedAt))!;
            var providerValue = createdAtProperty.GetTypeMapping().Converter!.ConvertToProvider(createdAt);
            Assert.Equal(DateTimeKind.Utc, Assert.IsType<DateTime>(providerValue).Kind);

            writeContext.Tasks.Add(new TaskItem(space.Id, "UTC task", null, TaskStatus.Todo, TaskPriority.Medium,
                user.Id, null, dueDate, createdAt));
            await writeContext.SaveChangesAsync(cancellationToken);
        }

        await using var readContext = CreateContext(connection);
        var task = await readContext.Tasks.SingleAsync(cancellationToken);

        Assert.Equal(DateTimeKind.Utc, task.CreatedAt.Kind);
        Assert.Equal(createdAt.Ticks, task.CreatedAt.Ticks);
        if (hasDueDate)
        {
            Assert.NotNull(task.DueDate);
            Assert.Equal(DateTimeKind.Utc, task.DueDate.Value.Kind);
            Assert.Equal(dueDate!.Value.ToUniversalTime(), task.DueDate.Value);
        }
        else
        {
            Assert.Null(task.DueDate);
        }
    }

    private static StrideDbContext CreateContext(SqliteConnection connection)
    {
        var options = new DbContextOptionsBuilder<StrideDbContext>()
            .UseSqlite(connection)
            .Options;

        return new StrideDbContext(options);
    }
}