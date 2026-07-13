<?php
	include_once("../connections/connection.php");	
	
	if (isset($_POST['save']) && $_FILES['studimage']['size'] > 0)
	{
	$regno = $_POST['regno'];
	$level = $_POST['level'];
	
	$pics = $_POST['studimage'];
	
		
		$rs = "SELECT studid , regno from schoolinfo.student_tb
				WHERE regno ='$regno'";
		$qu = mysql_query($rs);
		$rw = mysql_fetch_array($qu);
		$studid = $rw['studid'];
	
		// check if picture exists in the database
		$rscheck = "SELECT * from schoolinfo.studphoto
					WHERE studid = '$studid'";
		$qucheck = mysql_query($rscheck);
		
		
		
          $fileName       = $_FILES['studimage']['name']; // image file name
          $tmpName     = $_FILES['studimage']['tmp_name']; // name of the temporary stored file name
          $fileSize           = $_FILES['studimage']['size']; // size of the uploaded file
          $fileType     = $_FILES['studimage']['type']; // file type
 		
		
		$tmp = $_FILES["studimage"]["tmp_name"];
		$fp = fopen($tmp, 'r');
		$content = fread($fp, filesize($tmp));
        $content = addslashes($content);
        fclose($fp);
 			
			if(mysql_num_rows($qucheck) == 1)
		{
			mysql_query("UPDATE schoolinfo.studphoto
						set  picture = '$content'
						WHERE studid = '$studid'");
			echo "Picture already exists in the database ....";
		}
 		else
		{
         $query = "insert into schoolinfo.studphoto
					(studid, picture)
					values('$studid','$content')";
 
          mysql_query($query) or die('Error, query failed');
          $imgid = mysql_insert_id(); 
		  // autoincrement id of the uploaded entry
		}
 
          echo "<br>Image successfully uploaded to database<br>";
          header("Location: editstudent.php?studid=$studid&level=$level");
 
			
	}else die("You have not selected any image");
	
?>

<?php
	
	mysql_close($schoolcon);
	?>	