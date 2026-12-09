<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json");

// Connect to database
$conn = new mysqli("localhost", "root", "", "finzsports_db");

if ($conn->connect_error) {
    die(json_encode(["success" => false, "message" => "Database connection failed"]));
}

$data = json_decode(file_get_contents("php://input"));

if(isset($data->userEmail) && isset($data->password)) {
    $userEmail = $conn->real_escape_string($data->userEmail);
    $password = $data->password;

    // Find the user by email
    $sql = "SELECT * FROM users WHERE userEmail='$userEmail'";
    $result = $conn->query($sql);

    if ($result->num_rows > 0) {
        $user = $result->fetch_assoc();
        
        // Verify the password matches the hash in the database
        if (password_verify($password, $user['password'])) {
            
            // Remove the password before sending user data back to React for security
            unset($user['password']); 
            
            echo json_encode([
                "success" => true, 
                "message" => "Login successful",
                "user" => $user
            ]);
        } else {
            echo json_encode(["success" => false, "message" => "Incorrect password"]);
        }
    } else {
        echo json_encode(["success" => false, "message" => "Email not found"]);
    }
} else {
    echo json_encode(["success" => false, "message" => "Email and password required"]);
}
$conn->close();
?>