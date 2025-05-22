import gleam/bit_array.{base64_encode}
import gleam/crypto.{Sha256, hmac}
import gleam/int
import gleam/string

const secret = "super-duper-secret"

pub fn generate_token(user_id: String, expiry: Int) -> String {
  let data_bit_array =
    bit_array.from_string(string.concat([user_id, int.to_string(expiry), ""]))
  let secret_bit_array = bit_array.from_string(secret)
  base64_encode(hmac(data_bit_array, Sha256, secret_bit_array), False)
}

pub fn verify_token(token: String, user_id: String, expiry: Int) -> Bool {
  let expected = generate_token(user_id, expiry)
  token == expected
}
