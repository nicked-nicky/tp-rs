use serde::Serialize;
use uuid::Uuid;

use crate::entity::user;

/// Public representation of a user (never includes the password hash).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserResponse {
    pub id: Uuid,
    pub email: String,
    pub blocked: bool,
    pub is_admin: bool,
}

/// Converts a database model into its API response shape.
impl From<user::Model> for UserResponse {
    fn from(user: user::Model) -> Self {
        Self {
            id: user.id,
            email: user.email,
            blocked: user.blocked,
            is_admin: user.is_admin,
        }
    }
}
