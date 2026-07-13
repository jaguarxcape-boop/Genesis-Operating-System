<?php
include_once("../connections/connection.php");	
	$class = $_GET['class'];
	$studid = $_GET['studid'];
	
	$clsqu = mysql_query("SELECT levelid, deptid, class from schoolinfo.class WHERE cid = '$class'");
		$rwlcs = mysql_fetch_array($clsqu);
		$cls_level = $rwlcs['levelid'];
		$cls_dept = $rwlcs['deptid'];
		$cls_class = $rwlcs['class'];
		
	$listquery = mysql_query("SELECT id, code, subject_name from schoolinfo.subject
								WHERE levelid = '$cls_level' and optional =0 and 
								deptid = '$cls_dept' and status = 0");
	
	
	
		/// get current session
		$qusession = mysql_query("SELECT session from schoolassess.current_session");
		$rwsession = mysql_fetch_assoc($qusession);
		$csession = $rwsession['session'];
		
	while($subject = mysql_fetch_array($listquery))
	{
		$insub = $subject['code'];
		
		
			$instud = $studid;
			//echo $insub . "  ". $instud;
	// insert students into assessment table
		$query_p_duplication = mysql_query("SELECT * from schoolassess.assessment 
											WHERE studid = '$instud' and session = '$csession' and code ='$insub'");
		if(mysql_num_rows($query_p_duplication) ==1)
		{
			echo "Student with id " . $instud . " assessment has already been added";
		}
		else
		{
	
	$quassessment = mysql_query("insert into schoolassess.assessment
								(studid, session, code,cid)
								values('$instud','$csession','$insub','$class')") or die(mysql_error());
		}
		}
	
	

	echo "Students subjects added successfully";
	
	function preventDuplication()
	{
		
		
	}

?><?php
	
	mysql_close($schoolcon);
	?>	