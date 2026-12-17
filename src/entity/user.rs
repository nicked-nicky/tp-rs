use sea_orm::{
    ActiveValue::Set,
    entity::prelude::{async_trait::async_trait, *},
};

/// `users` table: credentials plus admin/blocked flags.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "users")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    #[sea_orm(unique)]
    pub email: String,
    /// Argon2 password hash.
    pub password: String,
    #[sea_orm(default_value = false)]
    pub blocked: bool,
    #[sea_orm(default_value = false)]
    pub is_admin: bool,
}

#[async_trait]
impl ActiveModelBehavior for ActiveModel {
    /// Fill in a random UUID when a new user is created.
    fn new() -> Self {
        Self {
            id: Set(Uuid::new_v4()),
            ..ActiveModelTrait::default()
        }
    }
}
