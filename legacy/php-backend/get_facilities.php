<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json");
require_once 'db_connect.php';

$sql = "SELECT * FROM facilities"; 
$result = $conn->query($sql);

$facilities = array();
if ($result->num_rows > 0) {
    while($row = $result->fetch_assoc()) {
        $facilities[] = $row;
    }
}
echo json_encode($facilities);
$conn->close();
?>