<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json");

// Handle browser CORS preflight request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$conn = new mysqli("localhost", "root", "", "finzsports_db");

if ($conn->connect_error) {
    die(json_encode(["success" => false, "message" => "Database connection failed"]));
}

$data = json_decode(file_get_contents("php://input"));

if(isset($data->bookingID) && isset($data->hostUserID) && isset($data->skillLevel) && isset($data->requiredPlayers) && isset($data->costPerPlayer)) {
    
    $bookingID = (int) $data->bookingID;
    $hostUserID = (int) $data->hostUserID;
    $skillLevel = $conn->real_escape_string($data->skillLevel);
    $requiredPlayers = (int) $data->requiredPlayers;
    $costPerPlayer = (float) $data->costPerPlayer;
    
    // 1. Insert into matches table
    $sql = "INSERT INTO matches (bookingID, hostUserID, skillLevel, requiredPlayers, currentPlayersCount, costPerPlayer, matchStatus) 
            VALUES ($bookingID, $hostUserID, '$skillLevel', $requiredPlayers, 1, $costPerPlayer, 'Open')";

    if ($conn->query($sql) === TRUE) {
        $matchID = $conn->insert_id;
        
        // 2. Insert host into match_participants as 'Paid'
        $playerSql = "INSERT INTO match_participants (matchID, userID, paymentStatus) 
                      VALUES ($matchID, $hostUserID, 'Paid')";
        
        if ($conn->query($playerSql) === TRUE) {
            echo json_encode(["success" => true, "matchID" => $matchID]);
        } else {
            echo json_encode(["success" => false, "message" => "Match created, but failed to add host: " . $conn->error]);
        }
    } else {
        echo json_encode(["success" => false, "message" => "Error creating match: " . $conn->error]);
    }
} else {
    echo json_encode(["success" => false, "message" => "Missing required match data."]);
}

$conn->close();
?>