<?php
include_once("../connections/connection.php");	

		

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Class Materials</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js" > </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		            
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
   
                                                
                                                
                                                
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:0%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="6" style="padding:1%;">MATERIALS NEEDED BY EACH CLASS FOR THE YEAR</td> </tr>
                                                           
                                                           
          <?php
					
			
			
			if(isset($_POST['send']))
			{
			 // get variables 
			 
			 $dept = $_POST['dept'];	
			 $session = $_POST['session'];
			 $mat = $_POST['mat'];
			 $quant = $_POST['quant'];	
			 $price = $_POST['price'];
			 
			 $tt = $quant*$price; 
		
				// prevent duplication
				preventDuplication($dept, $session, $mat);
				
				// insert into database
				$query_subject = mysql_query("insert into schoolmt.cls_lev_book
											(mid, session, deptid,  quant, unprice, ttprice)
								values('$mat', '$session', '$dept',  '$quant', '$price', '$tt')") or die(mysql_error());
						
				
				echo "<div style='color:#09C; font-weight:bold;'>   material ". $mat. " added successfully </div>";
			}
			
			
			function preventDuplication( $dept, $cls,  $name)
			{
				$qugetDuplicate = mysql_query("SELECT * from schoolmt.cls_lev_book 
											WHERE  mid = '$name' and deptid = '$dept' and session = '$cls'");	
				if(mysql_num_rows($qugetDuplicate) ==1)
				{
					echo "<div style='color:red; font-weight:bold;'> ";
					echo  $name . " " . " for ". $dept ." already exists in the datbase." ;exit;
					echo "<div>";
				}
			}
			
			
			$get_subject = mysql_query("select t1.mid, quant, unprice, ttprice,t2.material, t3.dept_name from schoolmt.cls_lev_book as t1
										left join schoolmt.materials as t2 on t2.mid = t1.mid
										left join schoolinfo.department as t3 on t3.deptid= t1.deptid
										order by t3.deptid, t2.type, t2.material");
				
				
		?>
              
                                                           
                                                            <tr>
                                                              <td colspan="6" style="color:#09C; font-weight:bold;">Please select and enter the required detials and click on th send button. </td> </tr>
                                                            
           <form name="frm" action="" method="post">                                                 
      <tr style="font-size:12px; font-weight:300">
       <td width="18%" class="gred">Department
         <div style="color:#F00; float:right; font-size:16px" >* </div></td> <td colspan="5">
           
           <select name="dept" required= "required">
             <option value=""> -- Department --</option>
             <?php
		   $tr_qu = mysql_query("select deptid, dept_name from schoolinfo.department
    								order by levelid ");
			while($yr = mysql_fetch_array($tr_qu))
			{
		   ?>
             <option value="<?php echo $yr['deptid']; ?>" > <?php echo $yr['dept_name']; ?> </option>
             <?php
			}
			?>
             </select>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;           &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;           &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
           Session
           
           <select name="session" required= "required">
             <option value=""> -- Session --</option>
             <?php
		   $tr_qu = mysql_query("select next_session from schoolinfo.academic_year 
									order by next_session desc
									limit 3 ");
			while($yr = mysql_fetch_array($tr_qu))
			{
		   ?>
             <option value="<?php echo $yr['next_session']; ?>" > <?php echo $yr['next_session']; ?> </option>
             <?php
			}
			?>
           </select>
         </td>
         </tr>
      <tr style="font-size:12px; font-weight:300">
       <td class="gred">School Material
         <div style="color:#F00; float:right; font-size:16px" >* </div></td> <td colspan="5"><select name="mat"  >
             <option value="N"> -- Select Materials --
             <?php
			 	// get level from database
				$queylevel = mysql_query("SELECT mid, material, t2.type_name  from schoolmt.materials as t1
											left join schoolmt.mat_type as t2 on t2.type = t1.type
											order by type_name, material;");
		  while($rowdept = mysql_fetch_array($queylevel))
		  {
		 ?>
             <option value="<?php  echo $rowdept['mid'];?>"> <?php  echo $rowdept['material'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
         
        
       </td> </tr>
         
          <tr>
      <td class="gred"> Quantity</td>
      	<td>
        <input type="text" name="quant" size = '20'  required= "required" />
            
       
        </td>
      	<td colspan="4">Unit Price (GH)
      	  <input type="text" name="price" size = '20' required= "required" />
    	  </td>
      	</tr>
                                                            <tr id='bgg'><td></td> <td></td> <td colspan="4"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
       </form>        
       
       
       
       <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
       	<td width="18%">  Code</td>
        <td width="33%"> Materials</td>
        <td width="15%" align="center">Class</td>
        <td width="16%" align="center">Quantity</td>
        <td width="18%" align="center">Unit Price</td>
        </tr>
       <?php
	   	while($rwsubject = mysql_fetch_array($get_subject))
		{
	   
	   ?>
       <tr>
     		  <td > <?php echo $rwsubject['mid']; ?>  </td>
               <td > <?php echo $rwsubject['material']; ?>  </td>
               <td align="center" ><?php echo $rwsubject['dept_name']; ?></td>
              <td align="center" ><?php echo $rwsubject['quant']; ?></td>
               <td align="center" ><?php echo $rwsubject['unprice']; ?></td>
                </tr>
       <?php
		}
	   ?>
     
       
       
       
       
       
       
       
                                                    </table>
                                                
                                                
                                                
                                           
                                    </td>
                                                
                                                
                                         
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>