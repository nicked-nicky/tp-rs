use chrono::Utc;
use sea_orm::{
    ActiveValue::Set, ColumnTrait, DbErr, EntityTrait, QueryFilter, UpdateResult, sea_query::Expr,
};

use sea_orm::entity::prelude::{async_trait::async_trait, *};

/// Persisted refresh token. The row `id` is the token's JWT `jti`.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "refresh_tokens")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    #[sea_orm(indexed)]
    pub user_id: Uuid,
    pub expires_at: DateTimeWithTimeZone,
    pub revoked: bool,
    pub created_at: DateTimeWithTimeZone,
}

#[async_trait]
impl ActiveModelBehavior for ActiveModel {
    /// Default new rows to an unredeemed, non-revoked token created now.
    fn new() -> Self {
        Self {
            id: Set(Uuid::new_v4()),
            created_at: Set(Utc::now().fixed_offset()),
            ..ActiveModelTrait::default()
        }
    }
}

/// Revokes one active token. `rows_affected == 0` means it was missing or
/// already revoked.
pub async fn revoke(db: &DatabaseConnection, id: Uuid) -> Result<UpdateResult, DbErr> {
    // Only flip rows that are not already revoked so callers can detect reuse.
    Entity::update_many()
        .col_expr(Column::Revoked, Expr::value(true))
        .filter(Column::Id.eq(id))
        .filter(Column::Revoked.eq(false))
        .exec(db)
        .await
}

/// Revokes every active refresh token belonging to a user.
pub async fn revoke_all_for_user(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> Result<UpdateResult, DbErr> {
    Entity::update_many()
        .col_expr(Column::Revoked, Expr::value(true))
        .filter(Column::UserId.eq(user_id))
        .filter(Column::Revoked.eq(false))
        .exec(db)
        .await
}
