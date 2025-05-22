import app/web
import gleam/bit_array.{base64_decode, base64_encode}
import gleam/crypto.{Sha256, hmac}
import gleam/http.{Get}
import gleam/int
import gleam/json
import gleam/string
import gleam/string_tree
import logging
import wisp.{type Request, type Response}

pub fn handle_request(req: Request) -> Response {
  use req <- web.middleware(req)

  case wisp.path_segments(req) {
    [] -> home_page(req)
    ["token"] -> issue_token(req)
    ["hello"] -> hello(req)
    _ -> wisp.not_found()
  }
}

fn home_page(req: Request) -> Response {
  use <- wisp.require_method(req, Get)

  let html = string_tree.from_string("Hello, Joe!")
  wisp.ok()
  |> wisp.html_body(html)
}

fn hello(req: Request) -> Response {
  use <- wisp.require_method(req, Get)

  wisp.json_response(
    json.to_string_tree(json.object([#("name", json.string("world"))])),
    200,
  )
}

const secret = "super-duper-secret"

fn generate_token(user_id: String, expiry: Int) -> String {
  let data_encoded =
    base64_decode(string.concat([user_id, int.to_string(expiry), ""]))
  let secret_encoded = base64_decode(secret)
  case data_encoded, secret_encoded {
    Ok(data), Ok(secret) -> {
      base64_encode(hmac(data, Sha256, secret), False)
    }
    Ok(_data), Error(_secret) -> {
      logging.log(logging.Alert, "Error decoding secret")
      ""
    }
    Error(_data), Ok(_secret) -> {
      logging.log(logging.Alert, "Error decoding data")
      ""
    }
    Error(_data), Error(_secret) -> {
      logging.log(logging.Alert, "Error decoding data and secret")
      ""
    }
  }
}

fn issue_token(req: Request) -> Response {
  use <- wisp.require_method(req, Get)

  let token = generate_token("123", 3600)
  wisp.json_response(
    json.to_string_tree(json.object([#("token", json.string(token))])),
    200,
  )
}
