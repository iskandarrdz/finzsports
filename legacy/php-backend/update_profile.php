<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json");

$conn = new mysqli("localhost", "root", "", "finzsports_db");

if ($conn->connect_error) {
    die(json_encode(["success" => false, "message" => "Database connection failed"]));
}

$data = json_decode(file_get_contents("php://input"));

if(isset($data->userID) && isset($data->userEmail) && isset($data->username)) {
    $userID = $conn->real_escape_string($data->userID);
    $userFullName = $conn->real_escape_string($data->userFullName);
    $username = $conn->real_escape_string($data->username);
    $userEmail = $conn->real_escape_string($data->userEmail);
    $userPhone = $conn->real_escape_string($data->userPhone);
    
    // Check if the updated email or username already exists for a DIFFERENT user
    $check_query = "SELECT * FROM users WHERE (userEmail='$userEmail' OR username='$username') AND userID != '$userID'";
    $result = $conn->query($check_query);

    if ($result->num_rows > 0) {
        echo json_encode(["success" => false, "message" => "Email or Username is already taken by another account."]);
    } else {
        // Base update query
        $sql = "UPDATE users SET userFullName='$userFullName', username='$username', userEmail='$userEmail', userPhone='$userPhone'";
        
        // If a new password was provided, hash it and add it to the update query
        if (!empty($data->password)) {
            $hashed_password = password_hash($data->password, PASSWORD_DEFAULT);
            $sql .= ", password='$hashed_password'";
        }

        $sql .= " WHERE userID='$userID'";

        if ($conn->query($sql) === TRUE) {
            // Fetch the updated user data to send back to React
            $fetch_sql = "SELECT * FROM users WHERE userID='$userID'";
            $updated_result = $conn->query($fetch_sql);
            $updated_user = $updated_result->fetch_assoc();
            
            // Remove password before sending to frontend
            unset($updated_user['password']);

            echo json_encode([
                "success" => true, 
                "message" => "Profile updated successfully",
                "user" => $updated_user
            ]);
        } else {
            echo json_encode(["success" => false, "message" => "Error updating profile: " . $conn->error]);
        }
    }
} else {
    echo json_encode(["success" => false, "message" => "Incomplete data provided. User ID is required."]);
}

$conn->close();
?>