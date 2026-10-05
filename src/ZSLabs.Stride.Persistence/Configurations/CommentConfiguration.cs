using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ZSLabs.Stride.Domain.Entities;

namespace ZSLabs.Stride.Persistence.Configurations;

public sealed class CommentConfiguration : IEntityTypeConfiguration<Comment>
{
    public void Configure(EntityTypeBuilder<Comment> builder)
    {
        builder.ToTable(tableBuilder =>
        {
            tableBuilder.HasCheckConstraint(
            "ck_comments_exactly_one_owner",
            "(task_id IS NOT NULL AND subtask_id IS NULL) OR (task_id IS NULL AND subtask_id IS NOT NULL)");
        });

        builder.HasKey(comment => comment.Id);

        builder.Property(comment => comment.Content)
            .IsRequired();

        builder.Property(comment => comment.CreatedAt)
            .IsRequired();
    }
}