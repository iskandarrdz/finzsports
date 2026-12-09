<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json");

// Connect to database
$conn = new mysqli("localhost", "root", "", "finzsports_db");

if ($conn->connect_error) {
    die(json_encode(["success" => false, "message" => "Database connection failed"]));
}

// Get React Data
$data = json_decode(file_get_contents("php://input"));

if(isset($data->username) && isset($data->userEmail) && isset($data->password) && isset($data->userFullName)) {
    
    $username = $conn->real_escape_string($data->username);
    $userFullName = $conn->real_escape_string($data->userFullName);
    $userEmail = $conn->real_escape_string($data->userEmail);
    $userPhone = isset($data->userPhone) ? $conn->real_escape_string($data->userPhone) : NULL;
    
    // Encrypt the password
    $hashed_password = password_hash($data->password, PASSWORD_DEFAULT);

    // Check if email or username already exists
    $check_query = "SELECT * FROM users WHERE userEmail='$userEmail' OR username='$username'";
    $result = $conn->query($check_query);

    if ($result->num_rows > 0) {
        echo json_encode(["success" => false, "message" => "Email or Username already exists"]);
    } else {
        // Insert new user
        $sql = "INSERT INTO users (username, userFullName, userEmail, password, userPhone) 
                VALUES ('$username', '$userFullName', '$userEmail', '$hashed_password', '$userPhone')";

        if ($conn->query($sql) === TRUE) {
            echo json_encode(["success" => true, "message" => "Registration successful"]);
        } else {
            echo json_encode(["success" => false, "message" => "Error: " . $conn->error]);
        }
    }
} else {
    echo json_encode(["success" => false, "message" => "Incomplete data provided"]);
}
$conn->close();
?>