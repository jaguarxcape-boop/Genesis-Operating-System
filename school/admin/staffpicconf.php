<?php
	include_once("../connections/connection.php");	
	
	if (isset($_POST['save']) && $_FILES['studimage']['size'] > 0)
	{
	$staffno = $_POST['stff'];
	
	//$pics = $_POST['studimage'];
	
		
		$rs = "SELECT staffid, staffno from schoolinfo.staff_tb
				WHERE staffno ='$staffno'";
		$qu = mysql_query($rs);
		$rw = mysql_fetch_array($qu);
		$studid = $rw['staffid'];
	
		// check if picture exists in the database
		$rscheck = "SELECT * from schoolinfo.staffphoto
					WHERE staffid = '$studid'";
		$qucheck = mysql_query($rscheck);
		
		if(mysql_num_rows($qucheck) == 1)
		{
			echo "Picture already exists in the database ...."; exit;
		}
		
          $fileName       = $_FILES['studimage']['name']; // image file name
          $tmpName     = $_FILES['studimage']['tmp_name']; // name of the temporary stored file name
          $fileSize           = $_FILES['studimage']['size']; // size of the uploaded file
          $fileType     = $_FILES['studimage']['type']; // file type
 		
		
		$tmp = $_FILES["studimage"]["tmp_name"];
		$fp = fopen($tmp, 'r');
		$content = fread($fp, filesize($tmp));
        $content = addslashes($content);
        fclose($fp);
 
 
         $query = "insert into schoolinfo.staffphoto
					(staffid, picture)
					values('$studid','$content')";
 
          mysql_query($query) or die('Error, query failed');
          $imgid = mysql_insert_id(); 
		  // autoincrement id of the uploaded entry
          mysql_close($schoolcon);
 
          echo "<br>Image successfully uploaded to database<br>";
          header("Location: employeefull.php?staff=$staffno");
 
			
	}else die("You have not selected any image");
	
?>

