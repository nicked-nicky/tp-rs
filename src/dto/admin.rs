use serde::Deserialize;
use validator::Validate;

/// Admin payload for blocking or unblocking a user.
#[derive(Debug, Validate, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateUserRequest {
    pub blocked: bool,
}
