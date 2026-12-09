<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json");

$conn = new mysqli("localhost", "root", "", "finzsports_db");
$data = json_decode(file_get_contents("php://input"));

if(isset($data->userID) && isset($data->pointsToDeduct)) {
    $userID = (int) $data->userID;
    $pointsToDeduct = (int) $data->pointsToDeduct;

    // Check balance first
    $checkQuery = $conn->query("SELECT rewardPoints FROM users WHERE userID = $userID");
    $user = $checkQuery->fetch_assoc();

    if($user['rewardPoints'] >= $pointsToDeduct) {
        // Deduct points
        $conn->query("UPDATE users SET rewardPoints = rewardPoints - $pointsToDeduct WHERE userID = $userID");
        
        echo json_encode(["success" => true, "newBalance" => $user['rewardPoints'] - $pointsToDeduct]);
    } else {
        echo json_encode(["success" => false, "message" => "Insufficient points."]);
    }
}
$conn->close();
?>